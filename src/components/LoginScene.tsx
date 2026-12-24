import type { Tone } from '@/lib/domain/journey';
import { Art } from './events/Art';

const CARDS: { title: string; by: string; tone: Tone; when: string; left: string }[] = [
  { title: 'Open Studio Weekend', by: 'Paper Lantern, Kochi', tone: 'later', when: 'Register by 30 January', left: '24 days left' },
  { title: 'Type & Tea Meetup', by: 'Small Hours, Chennai', tone: 'soon', when: 'Starts Thursday', left: '6 days left' },
  { title: 'Civic Design Jam', by: 'Studio North, Online', tone: 'now', when: 'Register by Sunday', left: '2 days left' },
];

/** What Pinned does, in a picture beside the login. Made-up events, the nearest one in front. */
export function LoginScene() {
  return (
    <div className="login-scene" aria-hidden="true">
      <div className="login-cards">
        {CARDS.map((c) => (
          <div key={c.title} className="login-card" data-tone={c.tone}>
            <strong>{c.title}</strong>
            <small>{c.by}</small>
            <Art title={c.title} tone={c.tone} imageUrl={null} />
            <span className="login-when"><b>{c.when}</b><i>{c.left}</i></span>
          </div>
        ))}
      </div>
    </div>
  );
}
