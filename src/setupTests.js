// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';
import { TextEncoder, TextDecoder } from 'util';

// jsPDF needs these, and the jsdom test environment doesn't provide them
Object.assign(global, { TextEncoder, TextDecoder });

// jsdom has no <dialog> methods, object URLs or scrolling
HTMLDialogElement.prototype.showModal = function showModal() { this.open = true; };
HTMLDialogElement.prototype.close = function close() { this.open = false; };
URL.createObjectURL = () => 'blob:test';
URL.revokeObjectURL = () => {};
window.scrollTo = () => {};
