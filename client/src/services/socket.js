import { io } from 'socket.io-client';
import { resolveSocketUrl } from '../utils/apiBase';

const URL = resolveSocketUrl();
export const socket = io(URL, { autoConnect: false, withCredentials: true });
