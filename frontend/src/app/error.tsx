'use client';
export default function Error({reset}:{reset:()=>void}) {
  return <main className="route-error"><h1>Let’s get you back on track.</h1><p>This page could not be loaded. Your saved work is safe.</p><button className="btn btn-primary" onClick={reset}>Try again</button><a href="/app">Back to workspace</a></main>;
}
