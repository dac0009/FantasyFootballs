export function firstName(name: string | null | undefined): string;
export function num(value: number | null | undefined, digits?: number): string;
export function ordinal(n: number): string;
export function pct(share: number): string;
export function dash(record: string): string;
export const ARCHETYPES: Record<string, { label: string; blurb: string }>;
export const BADGES: Record<string, string>;
export function badgeValue(key: string, value: number): string;
export interface Copy { title: string; body: string; note: string }
export function sceneCopy(type: string, data: unknown, owner: { name: string } | null): Copy;
