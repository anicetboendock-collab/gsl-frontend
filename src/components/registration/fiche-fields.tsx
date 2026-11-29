"use client";

import { Info, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { FieldError, HelpText, Input, Label, Textarea } from "@/components/ui/form-fields";
import { cn } from "@/lib/cn";
import {
  displayValue,
  fieldDomId,
  isRequired,
  isVisible,
  PRECISION_SUFFIX,
  type Answers,
  type FicheFieldDef,
  type FicheSectionDef,
} from "@/lib/registration";

export const REQUIRED_MARK = (
  <span className="ml-0.5 text-danger" aria-hidden="true">
    *
  </span>
);

/** Encadre de la fiche (« POURQUOI CE CHAMP COMPTE »...) ou texte parametre par l'administration. */
export function FicheNote({ title, text }: { title?: string; text: string }) {
  return (
    <div className="rounded-xl bg-primary-50/60 p-4 text-sm text-foreground">
      {title && <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary-700">{title}</p>}
      <p className="whitespace-pre-line break-words">{text}</p>
    </div>
  );
}

export function SectionHeading({ section }: { section: FicheSectionDef }) {
  const Tag = section.level > 1 ? "h3" : "h2";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Tag className={cn("font-display font-semibold text-foreground", section.level > 1 ? "text-base" : "text-lg")}>{section.title}</Tag>
      {section.badge && <Badge tone={section.badge.startsWith("Facultatif") ? "muted" : "primary"}>{section.badge}</Badge>}
    </div>
  );
}

interface FieldProps {
  field: FicheFieldDef;
  ctx: Answers;
  onChange: (name: string, value: unknown) => void;
  onBlur?: () => void;
  readonly?: boolean;
  origin?: string;
  error?: string;
  /** Nom du champ dans le DOM (champs du cadre reserve : prefixe distinct). */
  idPrefix?: string;
}

function Choices({
  field,
  ctx,
  onChange,
  onBlur,
  disabled,
  id,
  describedBy,
}: {
  field: FicheFieldDef;
  ctx: Answers;
  onChange: FieldProps["onChange"];
  onBlur?: () => void;
  disabled?: boolean;
  id: string;
  describedBy?: string;
}) {
  const multi = field.type === "multi";
  const value = ctx[field.name];
  const selected = multi ? ((value as string[] | undefined) ?? []) : value;
  const precisionName = field.name + PRECISION_SUFFIX;
  const precisionOption = field.options.find((o) => o.precision && (multi ? (selected as string[]).includes(o.value) : selected === o.value));
  return (
    <div className="space-y-2">
      <div className="grid gap-2" role={multi ? "group" : "radiogroup"} aria-labelledby={`${id}-legend`} aria-describedby={describedBy}>
        {field.options.map((option) => {
          const optionId = `${id}-${option.value}`;
          const checked = multi ? (selected as string[]).includes(option.value) : selected === option.value;
          return (
            <label
              key={option.value}
              htmlFor={optionId}
              className={cn(
                "flex min-w-0 cursor-pointer items-start gap-2 rounded-lg border border-border px-3 py-2 text-sm",
                checked && "border-primary-300 bg-primary-50/50",
                disabled && "cursor-not-allowed opacity-70",
              )}
            >
              <input
                id={optionId}
                type={multi ? "checkbox" : "radio"}
                name={id}
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                checked={checked}
                disabled={disabled}
                onChange={() => {
                  if (multi) {
                    const list = selected as string[];
                    onChange(field.name, checked ? list.filter((v) => v !== option.value) : [...list, option.value]);
                  } else {
                    onChange(field.name, option.value);
                  }
                }}
              />
              <span className="min-w-0 break-words">{option.label}</span>
            </label>
          );
        })}
      </div>
      {precisionOption && (
        <div className="pl-1">
          <Label htmlFor={`${id}-precision`}>{precisionOption.precisionLabel ? `Préciser (${precisionOption.precisionLabel})` : "Préciser"}</Label>
          <Input
            id={`${id}-precision`}
            value={(ctx[precisionName] as string | undefined) ?? ""}
            maxLength={500}
            disabled={disabled}
            onChange={(e) => onChange(precisionName, e.target.value)}
            onBlur={onBlur}
          />
        </div>
      )}
    </div>
  );
}

function Matrix({ field, ctx, onChange, disabled, id }: { field: FicheFieldDef; ctx: Answers; onChange: FieldProps["onChange"]; disabled?: boolean; id: string }) {
  const value = (ctx[field.name] as Record<string, Record<string, string>> | undefined) ?? {};
  function set(row: string, column: string, option: string) {
    onChange(field.name, { ...value, [row]: { ...(value[row] ?? {}), [column]: option } });
  }
  return (
    <div className="space-y-3">
      {field.rows.map((row) => (
        <fieldset key={row.name} className="min-w-0 rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-medium text-foreground">{row.label}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {field.columns.map((column) => (
              <div key={column.name} className="min-w-0" role="radiogroup" aria-label={`${row.label} : ${column.label}`}>
                <p className="mb-1 text-xs font-medium text-muted-foreground">{column.label}</p>
                <div className="flex flex-wrap gap-2">
                  {column.options.map((option) => {
                    const optionId = `${id}-${row.name}-${column.name}-${option.value}`;
                    const checked = value[row.name]?.[column.name] === option.value;
                    return (
                      <label
                        key={option.value}
                        htmlFor={optionId}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 py-1 text-sm",
                          checked && "border-primary-300 bg-primary-50/60",
                          disabled && "cursor-not-allowed opacity-70",
                        )}
                      >
                        <input
                          id={optionId}
                          type="radio"
                          name={`${id}-${row.name}-${column.name}`}
                          className="h-4 w-4 accent-primary"
                          checked={checked}
                          disabled={disabled}
                          onChange={() => set(row.name, column.name, option.value)}
                        />
                        {option.label}
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

function Table({ field, ctx, onChange, onBlur, disabled, id }: { field: FicheFieldDef; ctx: Answers; onChange: FieldProps["onChange"]; onBlur?: () => void; disabled?: boolean; id: string }) {
  const value = (ctx[field.name] as Record<string, unknown> | undefined) ?? {};
  return (
    <div className="space-y-3">
      {field.rows.map((row) => {
        const rowId = `${id}-${row.name}`;
        return (
          <div key={row.name} className="grid gap-1 sm:grid-cols-[minmax(0,1fr)_14rem] sm:items-center sm:gap-4">
            <Label htmlFor={rowId} className="mb-0">
              {row.label}
            </Label>
            <Input
              id={rowId}
              type={row.input === "number" ? "number" : "text"}
              inputMode={row.input === "number" ? "numeric" : undefined}
              min={row.input === "number" ? 0 : undefined}
              value={value[row.name] === undefined || value[row.name] === null ? "" : String(value[row.name])}
              disabled={disabled}
              onChange={(e) => {
                const raw = e.target.value;
                const next = { ...value, [row.name]: row.input === "number" ? (raw === "" ? "" : Number(raw)) : raw };
                onChange(field.name, next);
              }}
              onBlur={onBlur}
            />
          </div>
        );
      })}
    </div>
  );
}

/** Un champ de la fiche, rendu d'apres sa definition (saisie, ou lecture seule s'il vient du compte ou du KYU). */
export function FicheField({ field, ctx, onChange, onBlur, readonly, origin, error, idPrefix = "" }: FieldProps) {
  if (!isVisible(field, ctx)) return null;
  const id = fieldDomId(idPrefix + field.name);
  const required = isRequired(field, ctx);
  const helpId = field.help || origin ? `${id}-help` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [helpId, errorId].filter(Boolean).join(" ") || undefined;
  const value = ctx[field.name];
  const common = {
    id,
    disabled: readonly,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": describedBy,
    "aria-required": required || undefined,
  };

  const help = (
    <>
      {origin && (
        <p id={helpId} className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
          {origin}
        </p>
      )}
      {!origin && field.help && <HelpText>{field.help}</HelpText>}
      {error && (
        <div id={errorId}>
          <FieldError message={error} />
        </div>
      )}
    </>
  );

  if (field.type === "checkbox") {
    return (
      <div className="min-w-0" id={`${id}-wrapper`}>
        <label htmlFor={id} className={cn("flex min-w-0 items-start gap-2 rounded-lg border border-border p-3 text-sm", error && "border-danger/60")}>
          <input
            {...common}
            type="checkbox"
            className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
            checked={value === true}
            onChange={(e) => onChange(field.name, e.target.checked)}
          />
          <span className="min-w-0 break-words text-foreground">
            {field.label}
            {required && REQUIRED_MARK}
          </span>
        </label>
        {help}
      </div>
    );
  }

  if (field.type === "choice" || field.type === "multi" || field.type === "matrix") {
    return (
      <fieldset className="min-w-0" aria-describedby={describedBy} id={`${id}-wrapper`}>
        <legend id={`${id}-legend`} className="mb-2 text-sm font-medium text-foreground">
          {field.label}
          {required && REQUIRED_MARK}
        </legend>
        {field.type === "matrix" ? (
          <Matrix field={field} ctx={ctx} onChange={onChange} disabled={readonly} id={id} />
        ) : (
          <Choices field={field} ctx={ctx} onChange={onChange} onBlur={onBlur} disabled={readonly} id={id} describedBy={describedBy} />
        )}
        {help}
      </fieldset>
    );
  }

  if (field.type === "table") {
    return (
      <fieldset className="min-w-0" aria-describedby={describedBy} id={`${id}-wrapper`}>
        <legend className="mb-2 text-sm font-medium text-foreground">
          {field.rowHeader ? `${field.rowHeader} : ${field.label}` : field.label}
          {required && REQUIRED_MARK}
        </legend>
        <Table field={field} ctx={ctx} onChange={onChange} onBlur={onBlur} disabled={readonly} id={id} />
        {help}
      </fieldset>
    );
  }

  const text = value === undefined || value === null ? "" : String(value);
  return (
    <div className="min-w-0" id={`${id}-wrapper`}>
      <Label htmlFor={id}>
        {field.label}
        {required && REQUIRED_MARK}
      </Label>
      {field.type === "textarea" ? (
        <Textarea {...common} rows={4} value={text} maxLength={field.maxLength ?? undefined} onChange={(e) => onChange(field.name, e.target.value)} onBlur={onBlur} />
      ) : (
        <Input
          {...common}
          type={field.type === "date" ? "date" : field.type === "email" ? "email" : field.type === "phone" ? "tel" : field.type === "number" ? "number" : "text"}
          inputMode={field.type === "number" ? "numeric" : undefined}
          min={field.minimum ?? undefined}
          max={field.maximum ?? undefined}
          maxLength={field.maxLength ?? undefined}
          placeholder={field.placeholder ?? undefined}
          autoComplete={field.sensitive ? "off" : undefined}
          value={text}
          onChange={(e) => {
            const raw = e.target.value;
            onChange(field.name, field.type === "number" ? (raw === "" ? null : Number(raw)) : raw);
          }}
          onBlur={onBlur}
        />
      )}
      {help}
    </div>
  );
}

/** Reponse en lecture seule (fiche soumise, examen par l'administration). */
export function FicheValue({ field, ctx }: { field: FicheFieldDef; ctx: Answers }) {
  if (!isVisible(field, ctx)) return null;
  const value = displayValue(field, ctx);
  return (
    <div className="min-w-0 py-2">
      <dt className="text-xs font-medium text-muted-foreground">{field.label}</dt>
      <dd className="mt-0.5 break-words text-sm text-foreground">
        {value === null ? (
          <span className="text-muted-foreground">Non renseigné</span>
        ) : Array.isArray(value) ? (
          <ul className="space-y-1">
            {value.map((cells) => (
              <li key={cells[0]} className="flex flex-col gap-0.5 sm:flex-row sm:gap-2">
                <span className="min-w-0 sm:flex-1">{cells[0]}</span>
                <span className="font-medium sm:text-right">{cells.slice(1).join(" · ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <span className="whitespace-pre-line">{value}</span>
        )}
      </dd>
    </div>
  );
}

export function InfoLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground">
      <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}
