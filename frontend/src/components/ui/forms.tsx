"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { Eye, EyeOff, Search, CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconButton } from "./button";

type FieldProps = {
  "aria-describedby"?: string;
  id?: string;
  label: string;
  required?: boolean;
  error?: string;
  disabled?: boolean;
};
type InputProps = FieldProps & Omit<ComponentProps<"input">, "type">;

function Required() {
  return (
    <span aria-hidden className="text-destructive">
      {" "}
      *
    </span>
  );
}
export function FormLabel({
  htmlFor,
  children,
  required,
}: {
  htmlFor: string;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label className="field-label" htmlFor={htmlFor}>
      {children}
      {required && <Required />}
    </label>
  );
}
export function FieldError({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <p id={id} role="alert" className="flex gap-2 text-destructive">
      <CircleAlert aria-hidden size={20} className="shrink-0" />
      {children}
    </p>
  );
}

function descriptions(hint?: string, errorId?: string) {
  return [hint, errorId].filter(Boolean).join(" ") || undefined;
}

function useField({
  id,
  label,
  error,
  required,
  disabled,
  "aria-describedby": hint,
}: FieldProps) {
  const generated = useId();
  const key = id ?? generated;
  const errorId = key + "-error";
  return {
    attributes: {
      id: key,
      required,
      disabled,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": descriptions(hint, error ? errorId : undefined),
    },
    caption: (
      <FormLabel required={required} htmlFor={key}>
        {label}
      </FormLabel>
    ),
    message: error && <FieldError id={errorId}>{error}</FieldError>,
  };
}

function Input({
  label,
  error,
  className,
  leading,
  trailing,
  type,
  ...props
}: FieldProps &
  ComponentProps<"input"> & { leading?: ReactNode; trailing?: ReactNode }) {
  const { attributes, caption, message } = useField({ ...props, label, error });
  return (
    <div className="grid min-w-0 gap-1">
      {caption}
      <div className="relative flex items-center">
        {leading && (
          <span className="pointer-events-none absolute left-3 text-muted-foreground">
            {leading}
          </span>
        )}
        <input
          {...props}
          {...attributes}
          type={type}
          className={cn(
            "control",
            leading && "pl-14",
            trailing && "pr-14",
            className,
          )}
        />
        {trailing && <span className="absolute right-1">{trailing}</span>}
      </div>
      {message}
    </div>
  );
}
export function TextInput(props: InputProps) {
  return <Input {...props} type="text" />;
}
export function SearchInput(props: InputProps) {
  return (
    <Input
      {...props}
      type="search"
      leading={<Search aria-hidden size={20} />}
    />
  );
}
export function PhoneInput(props: InputProps) {
  return (
    <Input
      autoComplete="tel-national"
      inputMode="tel"
      {...props}
      type="tel"
      leading={<span>+91</span>}
      aria-label={props.label + " +91"}
    />
  );
}
export function PasswordInput({
  showLabel,
  hideLabel,
  ...props
}: InputProps & { showLabel: string; hideLabel: string }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Input
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <IconButton
          disabled={props.disabled}
          label={visible ? hideLabel : showLabel}
          variant="ghost"
          onClick={() => setVisible(!visible)}
        >
          <Icon aria-hidden />
        </IconButton>
      }
    />
  );
}
export function Textarea({
  label,
  error,
  className,
  ...props
}: FieldProps & ComponentProps<"textarea">) {
  const field = useField({ ...props, label, error });
  return (
    <div className="grid min-w-0 gap-1">
      {field.caption}
      <textarea
        rows={3}
        {...props}
        {...field.attributes}
        className={cn("control", className)}
      />
      {field.message}
    </div>
  );
}
export function Select({
  label,
  error,
  className,
  placeholder,
  children,
  ...props
}: FieldProps & ComponentProps<"select"> & { placeholder?: string }) {
  const field = useField({ ...props, label, error });
  return (
    <div className="grid min-w-0 gap-1">
      {field.caption}
      <select
        {...props}
        {...field.attributes}
        className={cn("control", className)}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {children}
      </select>
      {field.message}
    </div>
  );
}

function Choice({
  label,
  error,
  asSwitch,
  className,
  ...props
}: InputProps & { asSwitch?: boolean }) {
  const field = useField({ ...props, label, error });
  return (
    <div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 has-disabled:cursor-not-allowed has-disabled:text-muted-foreground">
        <input
          {...props}
          {...field.attributes}
          type="checkbox"
          role={asSwitch ? "switch" : undefined}
          className={cn(
            "size-5 shrink-0",
            asSwitch &&
              "h-7 w-12 appearance-none rounded-full bg-muted-foreground p-1 before:block before:size-5 before:rounded-full before:bg-card checked:bg-primary checked:before:translate-x-5 forced-colors:appearance-auto",
            className,
          )}
        />
        <span>
          {label}
          {props.required && <Required />}
        </span>
      </label>
      {field.message}
    </div>
  );
}
export function Checkbox(props: InputProps) {
  return <Choice {...props} />;
}
export function Switch(props: InputProps) {
  return <Choice {...props} asSwitch />;
}

type Option = { label: string; value: string; disabled?: boolean };
export function RadioGroup({
  options,
  label,
  error,
  name,
  required,
  disabled,
  id,
  ...props
}: FieldProps &
  Pick<InputProps, "name" | "onChange" | "value" | "defaultValue"> & {
    options: Option[];
  }) {
  const generated = useId();
  const key = id ?? generated;
  return (
    <fieldset
      disabled={disabled}
      id={key}
      aria-invalid={!!error}
      aria-describedby={descriptions(
        props["aria-describedby"],
        error ? key + "-error" : undefined,
      )}
    >
      <legend className="field-label">
        {label}
        {required && <Required />}
      </legend>
      {options.map((option) => (
        <label key={option.value} className="flex min-h-11 items-center gap-3">
          <input
            type="radio"
            className="size-5"
            required={required}
            name={name ?? key}
            disabled={option.disabled}
            value={option.value}
            onChange={props.onChange}
            checked={
              props.value === undefined
                ? undefined
                : props.value === option.value
            }
            defaultChecked={
              props.defaultValue === undefined
                ? undefined
                : props.defaultValue === option.value
            }
          />
          {option.label}
        </label>
      ))}
      {error && <FieldError id={key + "-error"}>{error}</FieldError>}
    </fieldset>
  );
}
