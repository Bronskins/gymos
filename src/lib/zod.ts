import { z } from "zod";

// Spanish default validation messages. Import `z` from here (not from "zod") so the
// locale is configured wherever schemas run: server actions and client forms.
z.config(z.locales.es());

export { z };
