export interface StateConfig<C = unknown> {
  name: string;
  onEnter?(ctx: C): void;
  onTick(dt: number, ctx: C): string | void;
  onExit?(ctx: C): void;
}

export class StateMachine<C = unknown> {
  private readonly states = new Map<string, StateConfig<C>>();
  private current: StateConfig<C> | null = null;

  addState(config: StateConfig<C>): this {
    this.states.set(config.name, config);
    return this;
  }

  setState(name: string, ctx: C): void {
    const next = this.states.get(name);
    if (!next) {
      throw new Error(`State "${name}" is not registered`);
    }
    if (this.current?.name === next.name) return;
    this.current?.onExit?.(ctx);
    this.current = next;
    this.current.onEnter?.(ctx);
  }

  getCurrentState(): string | null {
    return this.current?.name ?? null;
  }

  tick(dt: number, ctx: C): void {
    if (!this.current) return;
    const nextState = this.current.onTick(dt, ctx);
    if (typeof nextState === "string" && nextState !== this.current.name) {
      this.setState(nextState, ctx);
    }
  }

  stop(ctx?: C): void {
    if (this.current && ctx !== undefined) {
      this.current.onExit?.(ctx);
    }
    this.current = null;
  }
}
