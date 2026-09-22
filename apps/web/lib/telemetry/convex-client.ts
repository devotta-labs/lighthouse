import { ConvexReactClient, type MutationOptions } from "convex/react";
import {
  type ArgsAndOptions,
  type FunctionArgs,
  type FunctionReference,
  type FunctionReturnType,
  getFunctionName,
  type OptionalRestArgs,
} from "convex/server";

/** Capture failed calls before components handle them with a toast or inline error. */
type ErrorReporter = (
  error: unknown,
  functionName: string,
  functionType: "mutation" | "action"
) => void;

export class ObservedConvexClient extends ConvexReactClient {
  private readonly reportError: ErrorReporter;

  constructor(
    address: ConstructorParameters<typeof ConvexReactClient>[0],
    options: ConstructorParameters<typeof ConvexReactClient>[1],
    reportError: ErrorReporter
  ) {
    super(address, options);
    this.reportError = reportError;
  }

  private report(
    error: unknown,
    functionName: string,
    functionType: "mutation" | "action"
  ): void {
    try {
      this.reportError(error, functionName, functionType);
    } catch {
      /* A monitoring failure must not replace the backend exception. */
    }
  }

  override async mutation<Mutation extends FunctionReference<"mutation">>(
    mutation: Mutation,
    ...args: ArgsAndOptions<Mutation, MutationOptions<FunctionArgs<Mutation>>>
  ): Promise<FunctionReturnType<Mutation>> {
    try {
      return await super.mutation(mutation, ...args);
    } catch (error) {
      this.report(error, getFunctionName(mutation), "mutation");
      throw error;
    }
  }

  override async action<Action extends FunctionReference<"action">>(
    action: Action,
    ...args: OptionalRestArgs<Action>
  ): Promise<FunctionReturnType<Action>> {
    try {
      return await super.action(action, ...args);
    } catch (error) {
      this.report(error, getFunctionName(action), "action");
      throw error;
    }
  }
}
