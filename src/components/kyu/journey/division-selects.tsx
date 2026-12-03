"use client";

import { Input, Select } from "@/components/ui/form-fields";
import { useDivisions } from "@/lib/kyu/queries";
import { DIVISION_LEVEL_LABELS } from "@/lib/kyu/labels";
import { Field } from "@/components/kyu/journey/common";
import { AnnexError } from "@/components/admin-programme/kit";

export interface LocationValue {
  provinceId: string;
  cityId: string;
  communeId: string;
  communeText: string;
}

/**
 * Listes en cascade du referentiel administratif (spec §5) : province, puis
 * ville/territoire de la province, puis commune/secteur/chefferie. Une ville
 * sans subdivision au referentiel (`childrenCount = 0`) demande la commune en
 * texte libre (`communeText`, referentiel partiel a valider).
 */
export function DivisionSelects({
  idPrefix,
  value,
  onChange,
  errors = {},
  disabled,
}: {
  idPrefix: string;
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  errors?: Partial<Record<keyof LocationValue, string>>;
  disabled?: boolean;
}) {
  const provinces = useDivisions(null);
  const cities = useDivisions(value.provinceId || undefined, !!value.provinceId);
  const communes = useDivisions(value.cityId || undefined, !!value.cityId);
  const city = cities.data?.find((c) => c.id === value.cityId);
  const freeText = !!city && city.childrenCount === 0;

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Field id={`${idPrefix}-province`} label="Province" required error={errors.provinceId}>
        <Select
          id={`${idPrefix}-province`}
          value={value.provinceId}
          disabled={disabled}
          onChange={(e) => onChange({ provinceId: e.target.value, cityId: "", communeId: "", communeText: "" })}
        >
          <option value="">Choisir…</option>
          {provinces.data?.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field id={`${idPrefix}-city`} label="Ville / Territoire" required error={errors.cityId}>
        <Select
          id={`${idPrefix}-city`}
          value={value.cityId}
          disabled={disabled || !value.provinceId}
          onChange={(e) => onChange({ ...value, cityId: e.target.value, communeId: "", communeText: "" })}
        >
          <option value="">{value.provinceId ? "Choisir…" : "Choisissez d'abord la province"}</option>
          {cities.data?.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({DIVISION_LEVEL_LABELS[c.level]?.toLowerCase() ?? c.level})
            </option>
          ))}
        </Select>
      </Field>
      {freeText ? (
        <Field
          id={`${idPrefix}-commune-text`}
          label="Commune / Secteur / Chefferie"
          required
          error={errors.communeText}
          help="Non répertorié pour cette ville ou ce territoire : saisissez-le."
        >
          <Input
            id={`${idPrefix}-commune-text`}
            value={value.communeText}
            maxLength={80}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, communeId: "", communeText: e.target.value })}
          />
        </Field>
      ) : (
        <Field id={`${idPrefix}-commune`} label="Commune / Secteur / Chefferie" required error={errors.communeId}>
          <Select
            id={`${idPrefix}-commune`}
            value={value.communeId}
            disabled={disabled || !value.cityId}
            onChange={(e) => onChange({ ...value, communeId: e.target.value, communeText: "" })}
          >
            <option value="">{value.cityId ? "Choisir…" : "Choisissez d'abord la ville"}</option>
            {communes.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <AnnexError query={[provinces, cities, communes]} message="La liste des provinces, villes ou communes n'a pas pu être chargée." className="sm:col-span-3" />
    </div>
  );
}

/** Le front n'a que des identifiants dans le dossier : libelles pour le recapitulatif. */
export function useLocationNames(value: { provinceId: string | null; cityId: string | null; communeId: string | null }) {
  const provinces = useDivisions(null);
  const cities = useDivisions(value.provinceId ?? undefined, !!value.provinceId);
  const communes = useDivisions(value.cityId ?? undefined, !!value.cityId);
  return {
    queries: [provinces, cities, communes],
    province: provinces.data?.find((p) => p.id === value.provinceId)?.name,
    city: cities.data?.find((c) => c.id === value.cityId)?.name,
    commune: communes.data?.find((c) => c.id === value.communeId)?.name,
  };
}
