import { Compass } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { StatusScreen } from '@/components/StatusScreen';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="centered">
      <div className="status-wrap">
        <p className="brand"><Logo /></p>
        <StatusScreen icon={Compass} title="We can't find that page." action={{ label: 'Back to Home', href: '/' }}>
          The address may be mistyped, or the page has moved.
        </StatusScreen>
      </div>
    </main>
  );
}
