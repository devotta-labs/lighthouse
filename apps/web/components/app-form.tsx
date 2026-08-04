"use client";

import { createFormHook, createFormHookContexts } from "@tanstack/react-form";
import { Button } from "@workspace/ui/components/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";

const { fieldContext, formContext, useFieldContext, useFormContext } =
  createFormHookContexts();

type TextFieldProps = Omit<
  React.ComponentProps<"input">,
  "id" | "name" | "onBlur" | "onChange" | "value"
> & {
  description?: React.ReactNode;
  fieldClassName?: string;
  label: React.ReactNode;
  labelClassName?: string;
};

function TextField({
  "aria-describedby": ariaDescribedBy,
  description,
  fieldClassName,
  label,
  labelClassName,
  ...inputProps
}: TextFieldProps) {
  const field = useFieldContext<string>();
  const isInvalid = field.state.meta.errors.length > 0;
  const descriptionId = `${field.name}-description`;
  const errorId = `${field.name}-error`;
  const describedBy = [
    ariaDescribedBy,
    description ? descriptionId : undefined,
    isInvalid ? errorId : undefined,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <Field className={fieldClassName} data-invalid={isInvalid}>
      <FieldLabel className={labelClassName} htmlFor={field.name}>
        {label}
      </FieldLabel>
      <Input
        {...inputProps}
        aria-describedby={describedBy || undefined}
        aria-invalid={isInvalid}
        id={field.name}
        name={field.name}
        onBlur={field.handleBlur}
        onChange={(event) => field.handleChange(event.target.value)}
        value={field.state.value}
      />
      {isInvalid && (
        <FieldError errors={field.state.meta.errors} id={errorId} />
      )}
      {description && (
        <FieldDescription id={descriptionId}>{description}</FieldDescription>
      )}
    </Field>
  );
}

function formErrorMessage(error: unknown): string | undefined {
  if (typeof error === "string") {
    return error;
  }
  if (
    error &&
    typeof error === "object" &&
    "form" in error &&
    typeof error.form === "string"
  ) {
    return error.form;
  }
}

function SubmitError({
  className,
}: Pick<React.ComponentProps<typeof FieldError>, "className">) {
  const form = useFormContext();

  return (
    <form.Subscribe
      selector={(state) => formErrorMessage(state.errorMap.onSubmit)}
    >
      {(submitError) =>
        submitError ? (
          <FieldError className={className}>{submitError}</FieldError>
        ) : null
      }
    </form.Subscribe>
  );
}

type SubmitButtonProps = Omit<
  React.ComponentProps<typeof Button>,
  "children"
> & {
  label: React.ReactNode;
  submittingLabel: React.ReactNode;
};

function SubmitButton({
  disabled,
  label,
  submittingLabel,
  ...buttonProps
}: SubmitButtonProps) {
  const form = useFormContext();

  return (
    <form.Subscribe
      selector={(state) => [state.isFieldsValid, state.isSubmitting] as const}
    >
      {([isFieldsValid, isSubmitting]) => (
        <Button
          {...buttonProps}
          disabled={disabled || !isFieldsValid || isSubmitting}
          type="submit"
        >
          {isSubmitting ? submittingLabel : label}
        </Button>
      )}
    </form.Subscribe>
  );
}

export const { useAppForm } = createFormHook({
  fieldComponents: { TextField },
  fieldContext,
  formComponents: { SubmitButton, SubmitError },
  formContext,
});
