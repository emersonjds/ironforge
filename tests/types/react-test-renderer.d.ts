declare module "react-test-renderer" {
  import type { ElementType, ReactElement } from "react";

  export interface ReactTestInstance {
    props: Record<string, unknown> & { onPress?: () => unknown };
    findByType(type: ElementType): ReactTestInstance;
    findByProps(props: Record<string, unknown>): ReactTestInstance;
    findAllByType(type: ElementType): ReactTestInstance[];
  }

  export interface ReactTestRenderer {
    root: ReactTestInstance;
    unmount(): void;
  }

  export function create(element: ReactElement): ReactTestRenderer;
  export function act(callback: () => Promise<void>): Promise<void>;
}
