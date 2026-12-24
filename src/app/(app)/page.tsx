import type { Metadata } from 'next';
import { Home } from '@/components/home/Home';
import { loadScreen, type SearchParams } from './load-screen';

export const metadata: Metadata = { title: 'Home' };

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const { search, ...screen } = await loadScreen(searchParams);
  return <Home {...screen} search={search.toString()} deleted={search.get('deleted') ?? undefined} />;
}
