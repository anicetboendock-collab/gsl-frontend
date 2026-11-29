"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Loader2, Upload, X } from "lucide-react";
import type { FormSchema, FormFieldDef } from "@/modules/forms/dynamic-form";
import { Input, Label, Select, Textarea, HelpText } from "@/components/ui/form-fields";
import { Button } from "@/components/ui/button";
import { apiClient, ApiClientError } from "@/lib/api-client";
import { useToast } from "@/components/ui/toast";

export type FormValues = Record<string, unknown>;

interface DynamicFormRendererProps {
  schema: FormSchema;
  values: FormValues;
  onChange: (name: string, value: unknown) => void;
  disabled?: boolean;
  errors?: Record<string, string>;
}

/**
 * Rend un formulaire dont la structure est definie en base (Guichet.applicationFormSchema,
 * voir src/modules/forms/dynamic-form.ts) - un administrateur peut ajouter/retirer des
 * champs sans deploiement (10. Modularite du cahier des charges).
 */
export function DynamicFormRenderer({ schema, values, onChange, disabled, errors }: DynamicFormRendererProps) {
  return (
    <div className="space-y-5">
      {schema.map((field) => (
        <FieldRenderer
          key={field.name}
          field={field}
          value={values[field.name]}
          onChange={(v) => onChange(field.name, v)}
          disabled={disabled}
          error={errors?.[field.name]}
        />
      ))}
    </div>
  );
}

function FieldRenderer({
  field,
  value,
  onChange,
  disabled,
  error,
}: {
  field: FormFieldDef;
  value: unknown;
  onChange: (value: unknown) => void;
  disabled?: boolean;
  error?: string;
}) {
  const id = `field-${field.name}`;

  switch (field.type) {
    case "text":
      return (
        <FieldWrapper field={field} error={error}>
          <Input
            id={id}
            value={(value as string) ?? ""}
            maxLength={field.maxLength}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
          />
        </FieldWrapper>
      );
    case "textarea":
      return (
        <FieldWrapper field={field} error={error}>
          <Textarea
            id={id}
            value={(value as string) ?? ""}
            maxLength={field.maxLength}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
          />
        </FieldWrapper>
      );
    case "number":
      return (
        <FieldWrapper field={field} error={error}>
          <Input
            id={id}
            type="number"
            value={(value as number) ?? ""}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
          />
        </FieldWrapper>
      );
    case "date":
      return (
        <FieldWrapper field={field} error={error}>
          <Input
            id={id}
            type="date"
            value={(value as string)?.slice(0, 10) ?? ""}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
          />
        </FieldWrapper>
      );
    case "select":
      return (
        <FieldWrapper field={field} error={error}>
          <Select id={id} value={(value as string) ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
            <option value="" disabled>
              Choisir...
            </option>
            {(field.options ?? []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </Select>
        </FieldWrapper>
      );
    case "multiselect":
      return (
        <FieldWrapper field={field} error={error}>
          <div className="flex flex-wrap gap-2">
            {(field.options ?? []).map((opt) => {
              const selected = Array.isArray(value) && value.includes(opt);
              return (
                <button
                  type="button"
                  key={opt}
                  disabled={disabled}
                  onClick={() => {
                    const current = Array.isArray(value) ? (value as string[]) : [];
                    onChange(selected ? current.filter((v) => v !== opt) : [...current, opt]);
                  }}
                  className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                    selected
                      ? "border-primary bg-primary-50 text-primary-700"
                      : "border-border bg-surface text-muted-foreground hover:bg-surface-muted"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </FieldWrapper>
      );
    case "checkbox":
      return (
        <div className="flex items-start gap-2">
          <input
            id={id}
            type="checkbox"
            checked={Boolean(value)}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked)}
            className="focus-ring mt-1 h-4 w-4 rounded border-border"
          />
          <label htmlFor={id} className="text-sm text-foreground">
            {field.label} {field.required && <span className="text-danger">*</span>}
          </label>
        </div>
      );
    case "file":
      return (
        <FieldWrapper field={field} error={error}>
          <FileFieldInput
            documentId={typeof value === "string" ? value : undefined}
            disabled={disabled}
            onUploaded={(documentId) => onChange(documentId)}
            onCleared={() => onChange(undefined)}
          />
        </FieldWrapper>
      );
    default:
      return null;
  }
}

function FieldWrapper({ field, error, children }: { field: FormFieldDef; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <Label htmlFor={`field-${field.name}`}>
        {field.label} {field.required && <span className="text-danger">*</span>}
      </Label>
      {children}
      {field.helpText && <HelpText>{field.helpText}</HelpText>}
      {error && <p className="mt-1 text-sm text-danger">{error}</p>}
    </div>
  );
}

interface UploadedDoc {
  id: string;
  originalName: string;
}

function FileFieldInput({
  documentId,
  disabled,
  onUploaded,
  onCleared,
}: {
  documentId?: string;
  disabled?: boolean;
  onUploaded: (documentId: string) => void;
  onCleared: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploaded, setUploaded] = useState<UploadedDoc | null>(documentId ? { id: documentId, originalName: "Document" } : null);
  const { push } = useToast();

  // L'initialiseur de useState ne s'execute qu'au premier rendu : si la page
  // parente charge la candidature de maniere asynchrone (cas normal - voir
  // etudiant/candidatures/[id]/page.tsx), `documentId` peut n'arriver qu'apres
  // ce premier rendu et serait alors ignore sans cet effet, laissant le champ
  // afficher "Choisir un fichier" alors qu'un document est deja associe.
  useEffect(() => {
    if (documentId && uploaded?.id !== documentId) {
      setUploaded({ id: documentId, originalName: "Document" });
    } else if (!documentId && uploaded) {
      setUploaded(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("confidentiality", "INTERNAL");
      const res = await apiClient.upload<{ id: string; originalName: string }>("/documents", formData);
      if (res.data) {
        setUploaded(res.data);
        onUploaded(res.data.id);
      }
    } catch (error) {
      push({
        title: "Echec de l'envoi du fichier",
        description: error instanceof ApiClientError ? error.message : "Reessayez.",
        variant: "error",
      });
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  if (uploaded) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-border bg-surface-muted/50 px-3 py-2">
        <span className="flex items-center gap-2 text-sm text-foreground">
          <FileText className="h-4 w-4 text-primary" />
          {uploaded.originalName}
        </span>
        {!disabled && (
          <button
            type="button"
            onClick={() => {
              setUploaded(null);
              onCleared();
            }}
            className="focus-ring rounded p-1 text-muted-foreground hover:text-danger"
            aria-label="Retirer le fichier"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      <input ref={inputRef} type="file" className="hidden" onChange={handleFileSelect} disabled={disabled || uploading} />
      <Button type="button" variant="outline" size="sm" disabled={disabled || uploading} onClick={() => inputRef.current?.click()}>
        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {uploading ? "Envoi..." : "Choisir un fichier"}
      </Button>
      <HelpText>PDF, JPG, PNG, DOCX ou ZIP, 50 Mo maximum.</HelpText>
    </div>
  );
}
