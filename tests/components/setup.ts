import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// jsdom has no dialog behaviour.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute('open');
};

afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
});
