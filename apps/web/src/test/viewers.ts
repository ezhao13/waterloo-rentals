import { type Viewer } from '../lib/viewer';
import { reply, type StubReply } from './api';

export const TENANT: Viewer = {
  id: '6f1c2a9e-4b7d-4c1e-9a53-0d2e8f7b1c11',
  name: 'Priya Raman',
  email: 'priya.raman@example.com',
  avatarUrl: null,
  role: 'TENANT',
  isDemo: false,
};

export const LANDLORD: Viewer = {
  id: '0b8e5d34-91a2-4f6c-8d17-5e3c9a2b7f22',
  name: 'Daniel Okafor',
  email: 'daniel.okafor@example.com',
  avatarUrl: null,
  role: 'LANDLORD',
  isDemo: false,
};

/** Signed in for the first time: hasn't answered the role question. */
export const NEWCOMER: Viewer = {
  id: '3d9a7c51-2e6b-4a8f-b0c4-7f1e5d3a9b33',
  name: 'Sam Lee',
  email: 'sam.lee@example.com',
  avatarUrl: null,
  role: null,
  isDemo: false,
};

export function signedInAs(viewer: Viewer): StubReply {
  return reply.data({ me: viewer });
}
