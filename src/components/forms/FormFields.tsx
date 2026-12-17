import { useId } from "react";
import { fieldStyles } from "../ui/styles";

interface FieldShellProps {
  id: string;
  label: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: React.ReactNode;
}

const FieldShell = ({ id, label, required, error, className, children }: FieldShellProps) => (
  <div className={className}>
    <label htmlFor={id} className={fieldStyles.label}>
      {label}
      {required ? (
        <span aria-hidden className="ml-0.5 text-red-600">
          *
        </span>
      ) : null}
    </label>
    {children}
    {error ? (
      <p id={`${id}-error`} className={fieldStyles.error}>
        {error}
      </p>
    ) : null}
  </div>
);

interface SelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: { value: string; label: string }[];
  error?: string;
}

export const SelectField = ({ label, options, className, error, id, ...props }: SelectFieldProps) => {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} required={props.required} error={error} className={className}>
      <select
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={error ? fieldStyles.selectError : fieldStyles.select}
        {...props}
      >
        <option value="">Seleccionar...</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
};

interface InputFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export const InputField = ({ label, className, error, id, ...props }: InputFieldProps) => {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} required={props.required} error={error} className={className}>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={error ? fieldStyles.inputError : fieldStyles.input}
        {...props}
      />
    </FieldShell>
  );
};

interface TextAreaFieldProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
}

export const TextAreaField = ({ label, className, id, ...props }: TextAreaFieldProps) => {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} required={props.required} className={className}>
      <textarea id={fieldId} className={fieldStyles.textarea} {...props} />
    </FieldShell>
  );
};

/** Texto de ayuda bajo un grupo de campos. */
export const FieldHint = ({ children }: { children: React.ReactNode }) => (
  <p className="!mt-2 text-[12px] leading-4 tracking-[0.32px] text-slate-500">{children}</p>
);

interface StatusSelectFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Status agrupados por etapa. */
  groups: [string, string[]][];
}

/** Selector de status por etapa; conserva el valor guardado aunque ya no exista en Catálogos. */
export const StatusSelectField = ({ value, onChange, groups }: StatusSelectFieldProps) => {
  const fieldId = useId();
  const isMissing = Boolean(value) && !groups.some(([, items]) => items.includes(value));
  return (
    <FieldShell id={fieldId} label="Status" required>
      <select
        id={fieldId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
        className={fieldStyles.select}
      >
        <option value="">Seleccionar...</option>
        {isMissing && (
          <optgroup label="Status histórico">
            <option value={value}>{value}</option>
          </optgroup>
        )}
        {groups.map(([etapa, items]) => (
          <optgroup key={etapa} label={etapa}>
            {items.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </FieldShell>
  );
};

/** Casilla con su texto al lado. */
export const CheckboxField = ({
  label,
  hint,
  ...props
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: React.ReactNode;
  hint?: React.ReactNode;
}) => (
  <label className="flex cursor-pointer items-start gap-2.5 text-[14px] leading-5 text-slate-800">
    <input
      type="checkbox"
      className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-primary"
      {...props}
    />
    <span className="min-w-0">
      {label}
      {hint ? <span className="mt-0.5 block text-[12px] leading-4 text-slate-500">{hint}</span> : null}
    </span>
  </label>
);
