import type { MetadataRoute } from 'next';

/** Lets a phone or computer install Pinned, and share links and messages to it. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Pinned',
    short_name: 'Pinned',
    description: 'Keeps the dates of the events you care about, and emails you before they pass.',
    id: '/',
    start_url: '/',
    display: 'standalone',
    background_color: '#FBFCFE',
    theme_color: '#FBFCFE',
    icons: [
      { src: '/icons/192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    share_target: {
      action: '/share', method: 'POST', enctype: 'multipart/form-data',
      params: { title: 'title', text: 'text', url: 'url' },
    },
  };
}
