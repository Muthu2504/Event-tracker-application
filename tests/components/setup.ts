import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom has no dialog behaviour.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
  // Like browsers: focus moves to the autofocus element, else the first control.
  (this.querySelector<HTMLElement>('[autofocus]') ?? this.querySelector<HTMLElement>('button, input, select, textarea, a[href]'))?.focus();
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute('open');
};

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});
