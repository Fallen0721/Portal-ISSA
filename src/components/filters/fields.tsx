import { Search } from "lucide-react";
import { FilterField } from "../ui/FilterBar";
import { cn } from "../ui/cn";
import { fieldStyles } from "../ui/styles";

export const SearchFilter = ({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) => (
  <FilterField label="Buscar" className="sm:w-64">
    <div className="relative">
      <Search
        size={15}
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
      />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={cn(fieldStyles.input, "pl-8")}
      />
    </div>
  </FilterField>
);

export const DateFilter = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) => (
  <FilterField label={label} className="max-sm:!w-[calc(50%-0.375rem)] sm:w-[136px]">
    <input
      type="date"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={fieldStyles.input}
    />
  </FilterField>
);

export const SelectFilter = ({
  label,
  value,
  onChange,
  options,
  allLabel = "Todos",
  className = "sm:w-40",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: readonly (string | { value: string; label: string })[];
  /** Texto de la opción "all"; null la omite. */
  allLabel?: string | null;
  className?: string;
}) => (
  <FilterField label={label} className={className}>
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={fieldStyles.select}
    >
      {allLabel !== null && <option value="all">{allLabel}</option>}
      {options.map((option) => {
        const item = typeof option === "string" ? { value: option, label: option } : option;
        return (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        );
      })}
    </select>
  </FilterField>
);

export const MONEDA_OPTIONS = [
  { value: "L", label: "Lempiras (L)" },
  { value: "$", label: "Dólares ($)" },
] as const;
