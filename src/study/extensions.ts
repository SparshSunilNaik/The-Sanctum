import type { Application, Project } from '../data/types';

/**
 * Places for later, optional connections (for example reading a GitHub
 * repository's open issues, or a writing assistant), without building any
 * of them now. Sanctum has no server, no accounts and no paid services:
 * anything registered here must run in the browser, ask before it sends
 * anything anywhere, and keep working data on the device.
 *
 * Nothing is registered by default, and the workspace behaves the same
 * with an empty registry.
 */

export interface ProjectExtension {
  id: string;
  /** Shown on a button in the project view. */
  label: string;
  /** Whether it applies, e.g. only when a repository link is set. */
  appliesTo: (p: Project) => boolean;
  /** Runs on an explicit tap; returns a note to show, or nothing. */
  run: (p: Project) => Promise<string | void>;
}

export interface ApplicationExtension {
  id: string;
  label: string;
  appliesTo: (a: Application) => boolean;
  run: (a: Application) => Promise<string | void>;
}

const projectExtensions: ProjectExtension[] = [];
const applicationExtensions: ApplicationExtension[] = [];

export function registerProjectExtension(e: ProjectExtension): () => void {
  projectExtensions.push(e);
  return () => {
    const i = projectExtensions.indexOf(e);
    if (i >= 0) projectExtensions.splice(i, 1);
  };
}

export function registerApplicationExtension(e: ApplicationExtension): () => void {
  applicationExtensions.push(e);
  return () => {
    const i = applicationExtensions.indexOf(e);
    if (i >= 0) applicationExtensions.splice(i, 1);
  };
}

export const projectActions = (p: Project) => projectExtensions.filter((e) => e.appliesTo(p));
export const applicationActions = (a: Application) => applicationExtensions.filter((e) => e.appliesTo(a));
