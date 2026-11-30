import AppShell from '@/components/app-shell';
import PublicSite from '@/components/public-site';
import {notFound} from 'next/navigation';
const publicRoutes=new Set(['home','product','solutions','pricing','contact','resources','legal','privacy','terms','security','sign-in','sign-up','reset-password','verify-email','onboarding','p','book']);
const appRoutes=new Set(['','discovery','leads','opportunities','pipeline','deals','agents','mission-control','workflows','campaigns','inbox','approvals','proposals','catalog','knowledge','meetings','calendar','tasks','analytics','integrations','settings','notifications','runs','help']);
export default async function Page({params}: {params: Promise<{slug?: string[]}>}) {
  const {slug = []} = await params;
  if(slug[0]==='app' ? !appRoutes.has(slug[1]||'') : !publicRoutes.has(slug[0]||'home'))notFound();
  return slug[0] === 'app' ? <AppShell segments={slug.slice(1)} /> : <PublicSite segments={slug} />;
}
