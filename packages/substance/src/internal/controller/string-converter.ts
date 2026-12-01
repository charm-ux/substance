/**
 * @license
 * Copyright 2022 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from @material/web 2.5.0 (Apache-2.0, Copyright Google LLC); modified for Substance.
 * Changes: none to the code; the source is unchanged apart from this notice.
 */

export const stringConverter = {
  fromAttribute(value: string | null): string {
    return value ?? '';
  },
  toAttribute(value: string): string | null {
    return value || null;
  },
};
