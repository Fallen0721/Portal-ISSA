import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Une clases y deja ganar a la última cuando dos chocan (h-8 y h-10). */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));
