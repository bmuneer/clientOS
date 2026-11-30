"use client";
import { useCallback, useEffect, useRef, useState } from "react";
export type RecordItem = {
  id: string;
  name: string;
  status: string;
  [key: string]: any;
};
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T = any>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const csrf =
    typeof document !== "undefined"
      ? document.cookie
          .split("; ")
          .find((c) => c.startsWith("clientos_csrf="))
          ?.split("=")
          .slice(1)
          .join("=")
      : undefined;
  if (csrf) headers.set("X-CSRF-Token", decodeURIComponent(csrf));
  const response = await fetch(
    path.startsWith("/api/")
      ? path
      : `/api/v1${path.startsWith("/") ? "" : "/"}${path}`,
    { ...options, headers, credentials: "include", cache: "no-store" },
  );
  if (response.status === 204) return undefined as T;
  const body = await response
    .json()
    .catch(() => ({ detail: "The server returned an unexpected response." }));
  if (!response.ok) {
    const detail = body.detail;
    const message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail
              .map(
                (d: { msg: string; loc?: string[] }) =>
                  `${d.loc?.slice(1).join(" ") || "Field"}: ${d.msg}`,
              )
              .join("; ")
          : detail?.message ||
            body.message ||
            "This action could not be completed.";
    throw new ApiError(message, response.status);
  }
  return body as T;
}
export type RecordFilters = {
  search?: string;
  status?: string;
  category?: string;
  type?: string;
  reason?: string;
  pageSize?: number;
};
export function useRecords(resource: string, filters: RecordFilters = {}) {
  const [items, setItems] = useState<RecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = Math.max(1, Math.min(filters.pageSize || 50, 100));
  const {
    search = "",
    status = "",
    category = "",
    type = "",
    reason = "",
  } = filters;
  const controller = useRef<AbortController | null>(null);
  const reload = useCallback(async () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setLoading(true);
    setError("");
    const [path, existingQuery = ""] = resource.split("?");
    const query = new URLSearchParams(existingQuery);
    query.set("page", String(page));
    query.set("page_size", String(pageSize));
    if (search) query.set("search", search);
    if (status) query.set("status", status);
    if (category) query.set("category", category);
    if (type) query.set("type", type);
    if (reason) query.set("reason", reason);
    try {
      const data = await api<{ items: RecordItem[]; total: number }>(
        `/${path}?${query}`,
        { signal: request.signal },
      );
      if (!request.signal.aborted) {
        setItems(data.items || []);
        setTotal(data.total ?? data.items?.length ?? 0);
      }
    } catch (e) {
      if (!request.signal.aborted)
        setError(e instanceof Error ? e.message : "Could not load records.");
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, [resource, page, pageSize, search, status, category, type, reason]);
  useEffect(() => {
    setPage(1);
  }, [resource, pageSize, search, status, category, type, reason]);
  useEffect(() => {
    void reload();
    return () => controller.current?.abort();
  }, [reload]);
  return {
    items,
    loading,
    error,
    reload,
    total,
    page,
    setPage,
    pageSize,
    hasNext: page * pageSize < total,
    hasPrevious: page > 1,
  };
}
export function exportCSV(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const safe = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[=+@\-\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replaceAll('"', '""')}"`;
  };
  const blob = new Blob(
    [
      "\ufeff" +
        [
          keys.map(safe).join(","),
          ...rows.map((r) => keys.map((k) => safe(r[k])).join(",")),
        ].join("\r\n"),
    ],
    { type: "text/csv;charset=utf-8;" },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
