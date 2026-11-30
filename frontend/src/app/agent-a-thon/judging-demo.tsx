"use client";

import { useState } from "react";
import SsiDemoButton from "../../components/ssi-demo-button";
import Image from "next/image";
import { type JudgeRun, type Prospect } from "../../lib/judging-scenarios";
import styles from "./judging.module.css";

export function JudgingDemo({ prospects, unavailable, workspaceDemo }: { prospects: Prospect[]; unavailable: string[]; workspaceDemo: boolean }) {
  const [selectedId, setSelectedId] = useState<Prospect["id"]>(prospects[0]?.id ?? "");
  const [run, setRun] = useState<JudgeRun | null>(null);
  const [busy, setBusy] = useState(false);

  const selected = prospects.find((item) => item.id === selectedId);

  async function start() {
    setBusy(true);
    setRun(null);
    try {
      const response = await fetch("/agent-a-thon/run", {
        method: "POST",
        signal: AbortSignal.timeout(60_000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prospectId: selectedId }),
      });
      const output: JudgeRun = await response.json();
      setRun({ ...output, steps: output.steps ?? [] });
    } catch {
      setRun({ steps: [], error: "The demo could not reach the server. Try again shortly." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <Image src="/assets/brand/clientos-symbol.png" alt="" width={32} height={32} unoptimized />
          <span>ClientOS</span>
        </div>
        {workspaceDemo && <SsiDemoButton className={styles.start}>Open SSI demo workspace</SsiDemoButton>}
      </header>
      <section className={styles.hero}>
        <h1>U.S. sales prospects for SSI</h1>
        <p>These companies are hiring for work related to Strategic Systems International’s AI, data and software engineering services. A job opening is an exploratory sales signal. Vendor interest still needs confirmation.</p>
      </section>

      <div className={styles.workspace}>
        <section className={styles.picker} aria-labelledby="sample-prospects">
          <h2 id="sample-prospects">Public hiring signals</h2>
          {unavailable.length > 0 && <p role="status">Source temporarily unavailable: {unavailable.join(", ")}.</p>}
          {!prospects.length && <p>No matching postings available. Refresh to check again.</p>}
          <fieldset className={styles.prospects} disabled={busy} aria-labelledby="sample-prospects">
            {prospects.map((prospect) => (
              <label className={styles.option} key={prospect.id} data-selected={selectedId === prospect.id}>
                <input
                  type="radio"
                  name="prospect"
                  value={prospect.id}
                  checked={selectedId === prospect.id}
                  onChange={() => { setSelectedId(prospect.id); setRun(null); }}
                />
                <span>
                  <strong>{prospect.company}</strong>
                  <span>{prospect.location}</span>
                  <span className={styles.signal}>{prospect.signal}</span>
                </span>
              </label>
            ))}
          </fieldset>
          {selected && <p><a href={selected.source} target="_blank" rel="noreferrer">View employer posting ↗</a></p>}
          <button className={styles.start} type="button" disabled={busy || !selected} onClick={start}>
            {busy ? "Agents are working…" : "Qualify prospect and draft outreach"}
          </button>
        </section>

        <section className={styles.results} aria-labelledby="agent-activity" aria-busy={busy}>
          <h2 id="agent-activity">Agent activity</h2>
          {!run && <p role="status">{busy ? "Running the live workflow through SSI LiteLLM." : "Select a hiring signal to see its fit for SSI and prepare a draft."}</p>}
          {run?.steps.length ? (
            <ol className={styles.trace}>
              {run.steps.map((step) => (
                <li key={step.title}>
                  <h3>{step.title}</h3>
                  <div className={styles.actor}>{step.actor}</div>
                  <p>{step.detail}</p>
                </li>
              ))}
            </ol>
          ) : null}
          {run?.error && <p className={styles.error} role="alert">{run.error}</p>}
          {run?.draft && (
            <article className={styles.draft}>
              <h3>Outreach draft for review</h3>
              <p>{run.draft}</p>
            </article>
          )}
        </section>
      </div>
    </main>
  );
}
