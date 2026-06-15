"use client";

import * as React from "react";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface AuditFilterValues {
  category: string;
  severity: string;
  from: string;
  to: string;
  search: string;
}

interface AuditFiltersProps {
  values: AuditFilterValues;
  onChange: (values: AuditFilterValues) => void;
  /**
   * Hide the category filter — useful on tabbed pages where the category is
   * controlled by the tab nav.
   */
  hideCategory?: boolean;
}

const CATEGORY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "auth", label: "Auth" },
  { value: "member", label: "Member" },
  { value: "sso", label: "SSO" },
  { value: "class", label: "Class" },
  { value: "tenant", label: "Tenant" },
  { value: "admin", label: "Admin" },
  { value: "curriculum", label: "Curriculum" },
  { value: "scim", label: "SCIM" },
  { value: "system", label: "System" },
];

const SEVERITY_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "info", label: "Info" },
  { value: "warning", label: "Warning" },
  { value: "critical", label: "Critical" },
];

const ALL_SENTINEL = "__ALL__";

export const EMPTY_AUDIT_FILTERS: AuditFilterValues = {
  category: "",
  severity: "",
  from: "",
  to: "",
  search: "",
};

export function AuditFilters({ values, onChange, hideCategory }: AuditFiltersProps) {
  const update = <K extends keyof AuditFilterValues>(
    key: K,
    next: AuditFilterValues[K],
  ) => {
    onChange({ ...values, [key]: next });
  };

  const hasFilters = Boolean(
    values.category ||
      values.severity ||
      values.from ||
      values.to ||
      values.search,
  );

  return (
    <div className="flex flex-wrap items-end gap-3">
      {!hideCategory && (
        <div className="flex flex-col gap-1">
          <Label htmlFor="audit-filter-category" className="text-xs">
            Category
          </Label>
          <Select
            value={values.category === "" ? ALL_SENTINEL : values.category}
            onValueChange={(val) =>
              update("category", val === ALL_SENTINEL ? "" : val)
            }
          >
            <SelectTrigger id="audit-filter-category" className="w-40">
              <SelectValue placeholder="All categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_SENTINEL}>All categories</SelectItem>
              {CATEGORY_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <Label htmlFor="audit-filter-severity" className="text-xs">
          Severity
        </Label>
        <Select
          value={values.severity === "" ? ALL_SENTINEL : values.severity}
          onValueChange={(val) =>
            update("severity", val === ALL_SENTINEL ? "" : val)
          }
        >
          <SelectTrigger id="audit-filter-severity" className="w-36">
            <SelectValue placeholder="All severities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_SENTINEL}>All severities</SelectItem>
            {SEVERITY_OPTIONS.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1">
        <Label htmlFor="audit-filter-from" className="text-xs">
          From
        </Label>
        <Input
          id="audit-filter-from"
          type="date"
          className="w-40"
          value={values.from}
          onChange={(e) => update("from", e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1">
        <Label htmlFor="audit-filter-to" className="text-xs">
          To
        </Label>
        <Input
          id="audit-filter-to"
          type="date"
          className="w-40"
          value={values.to}
          onChange={(e) => update("to", e.target.value)}
        />
      </div>

      <div className="flex flex-col gap-1">
        <Label htmlFor="audit-filter-search" className="text-xs">
          Search by email
        </Label>
        <Input
          id="audit-filter-search"
          type="search"
          placeholder="email@example.com"
          className="w-56"
          value={values.search}
          onChange={(e) => update("search", e.target.value)}
        />
      </div>

      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          className="self-end gap-1"
          onClick={() => onChange(EMPTY_AUDIT_FILTERS)}
        >
          <X className="h-3 w-3" />
          Clear
        </Button>
      )}
    </div>
  );
}
