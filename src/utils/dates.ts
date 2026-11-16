import { format, parseISO, differenceInDays } from 'date-fns';
import { es } from 'date-fns/locale';

// Convierte una fecha de la API a Date local.
// - "YYYY-MM-DD" (input type="date", filtros) es un día de calendario: se toma
//   como medianoche local; new Date() lo leería como UTC y caería el día anterior.
// - Un ISO con hora (lo que devuelve la API) es un instante: se respeta y se
//   lee en hora local. Cortarlo con slice(0, 10) toma el día en UTC, que a
//   partir de las 6pm (UTC-6) ya es el día siguiente.
export const toLocalDate = (value: string): Date => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        const [y, m, d] = value.split("-").map(Number);
        return new Date(y, m - 1, d);
    }
    return new Date(value);
};

// Día de calendario local ("YYYY-MM-DD") de una fecha de la API: valor para
// <input type="date"> y para comparar contra filtros "YYYY-MM-DD".
export const toDateKey = (value: string): string => format(toLocalDate(value), "yyyy-MM-dd");

export const toNullableDateKey = (value: string | null | undefined): string | null =>
    value ? toDateKey(value) : null;

// Hoy en hora local, como "YYYY-MM-DD".
export const todayKey = (): string => format(new Date(), "yyyy-MM-dd");

export const formatDate = (dateStr: string | null | undefined, formatStr: string = 'dd/MM/yyyy') => {
    if (!dateStr) return '-';
    try {
        return format(toLocalDate(dateStr), formatStr, { locale: es });
    } catch (e) {
        return dateStr;
    }
};

export const calculateDays = (start: string, end: string) => {
    try {
        return differenceInDays(parseISO(end), parseISO(start)) + 1; // Inclusive
    } catch (e) {
        return 0;
    }
};
