declare module "react-test-renderer" {
  import type { ElementType, ReactElement } from "react";

  export interface ReactTestInstance {
    type: ElementType | string;
    children: Array<ReactTestInstance | string>;
    props: Record<string, unknown> & { onPress?: () => unknown };
    findAll(predicate: (node: ReactTestInstance) => boolean): ReactTestInstance[];
    findByType(type: ElementType): ReactTestInstance;
    findByProps(props: Record<string, unknown>): ReactTestInstance;
    findAllByType(type: ElementType): ReactTestInstance[];
  }

  export interface ReactTestRenderer {
    root: ReactTestInstance;
    update(element: ReactElement): void;
    unmount(): void;
  }

  export function create(element: ReactElement): ReactTestRenderer;
  export function act(callback: () => unknown): Promise<void>;
}
