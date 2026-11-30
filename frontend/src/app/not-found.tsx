import Link from 'next/link';
export default function NotFound(){return <main className="route-error"><span className="brand-mark"/><h1>That page has moved out of view.</h1><p>Check the address, or head back to your workspace.</p><Link href="/app" className="btn btn-primary">Back to workspace</Link><Link href="/">ClientOS home</Link></main>}
