declare function createModule(options?: Record<string, unknown>): Promise<{
  ccall: (name: string, ret: string, argTypes: string[], args: unknown[]) => any;
}>;
export default createModule;
