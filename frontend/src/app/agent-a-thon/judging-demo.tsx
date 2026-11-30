"use client";

import { useState } from "react";
import Image from "next/image";
import { prospects, type JudgeRun, type Prospect } from "../../lib/judging-scenarios";
import styles from "./judging.module.css";

export function JudgingDemo() {
  const [selectedId, setSelectedId] = useState<Prospect["id"]>(prospects[0].id);
  const [run, setRun] = useState<JudgeRun | null>(null);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true);
    setRun(null);
    try {
      const response = await fetch("/agent-a-thon/run", {
        method: "POST",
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
        <span>SSI Agent-A-Thon</span>
      </header>
      <section className={styles.hero}>
        <h1>Find a fit for your IT and AI services</h1>
        <p>Choose a fictional prospect. ClientOS checks the evidence, decides if the prospect fits a U.S. software house campaign, and drafts an introduction when there’s a match.</p>
      </section>

      <div className={styles.workspace}>
        <section className={styles.picker} aria-labelledby="sample-prospects">
          <h2 id="sample-prospects">Sample prospects</h2>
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
          <button className={styles.start} type="button" disabled={busy} onClick={start}>
            {busy ? "Agents are working…" : "Run prospect workflow"}
          </button>
        </section>

        <section className={styles.results} aria-labelledby="agent-activity" aria-busy={busy}>
          <h2 id="agent-activity">Agent activity</h2>
          {!run && <p role="status">{busy ? "Running the live workflow through SSI LiteLLM." : "Run a prospect to see the evidence lookup, the qualification decision, and any draft."}</p>}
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
