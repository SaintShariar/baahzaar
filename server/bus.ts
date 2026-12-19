import { EventEmitter } from 'node:events';

export type UserMessage =
  | { type: 'alert'; data: unknown }
  | { type: 'order'; data: unknown }
  | { type: 'portfolio' };

/** Emits `message` (userId: number, message: UserMessage) for delivery to that user's open sockets. */
export const userBus = new EventEmitter();

export function notifyUser(userId: number, message: UserMessage) {
  userBus.emit('message', userId, message);
}
