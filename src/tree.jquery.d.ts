// The options that setOption can change. The other options can only be set
// when the tree is created.
type JQTreeChangeableOption =
    | "animationSpeed"
    | "dataUrl"
    | "dragAndDrop"
    | "keyboardSupport"
    | "multiSelect"
    | "onCanSelectNode"
    | "selectable"
    | "slide"
    | "startDndDelay"
    | "tabIndex";

/** A tree event, for example `JQTreeEvent<"tree.move">`. */
type JQTreeEvent<
    Name extends keyof JQTreeEventProperties = keyof JQTreeEventProperties,
> = JQTreeEventProperties[Name] & JQuery.TriggeredEvent<HTMLElement>;

/**
 * The properties that jqTree adds to the jQuery event of each tree event.
 * `$tree.on("tree.move", (event) => event.move_info)` is typed with these.
 */
interface JQTreeEventProperties {
    "tree.activate": { click_event: KeyboardEvent; node: JQTreeNode };
    "tree.click": { click_event: MouseEvent; node: JQTreeNode };
    "tree.close": { node: JQTreeNode };
    "tree.contextmenu": { click_event: MouseEvent; node: JQTreeNode };
    "tree.dblclick": { click_event: MouseEvent; node: JQTreeNode };
    "tree.init": {};
    "tree.load_data": {
        /** The node whose children were loaded; not set for the whole tree. */
        parent_node?: JQTreeNode | null;
        tree_data?: JQTreeNodeData[];
    };
    "tree.load_failed": {
        /** The error thrown by `fetch`, if the request failed with a network error. */
        error?: unknown;
        /** The response, if the request returned an error status. */
        response?: Response;
    };
    "tree.loading_data": {
        /** The li of the node, or the element of the tree. */
        $el: JQuery;
        /** True before the data is loaded, false after. */
        isLoading: boolean;
        /** The node whose children load, or null for the whole tree. */
        node: JQTreeNode | null;
    };
    "tree.move": { move_info: JQTreeMoveInfo };
    "tree.open": { node: JQTreeNode };
    "tree.refresh": {};
    /** Triggered when a node is selected, and also when a node is deselected. */
    "tree.select":
        | {
              /** The node that was selected before, if any. */
              deselected_node: JQTreeNode | null;
              node: JQTreeNode;
              previous_node?: undefined;
          }
        | {
              deselected_node?: undefined;
              /** null: a node was deselected. */
              node: null;
              /** The node that was deselected. */
              previous_node: JQTreeNode;
          };
}

interface JQTreeMoveInfo {
    /** Applies the move, after `preventDefault` was called on the event. */
    do_move: () => void;
    moved_node: JQTreeNode;
    original_event: Event;
    position: JQTreePosition;
    previous_parent: JQTreeNode | null;
    target_node: JQTreeNode;
}

interface JQTreeNode {
    [key: string]: unknown;
    children: JQTreeNode[];
    element?: HTMLElement;
    /** The data of the children, or of the node itself with `includeParent`. */
    getData(includeParent?: boolean): JQTreeNodeRecord[];
    getLastChild(): JQTreeNode | null;
    /** The level of the node; a top-level node has level 1. */
    getLevel(): number;
    /** The next node in the tree, depth first. */
    getNextNode(includeChildren?: boolean): JQTreeNode | null;
    getNextSibling(): JQTreeNode | null;
    getNextVisibleNode(): JQTreeNode | null;
    getParent(): JQTreeNode | null;
    getPreviousNode(): JQTreeNode | null;
    getPreviousSibling(): JQTreeNode | null;
    getPreviousVisibleNode(): JQTreeNode | null;
    hasChildren(): boolean;
    id?: JQTreeNodeId;
    is_open: boolean;
    /** True if the node has children, or will load them on demand. */
    isFolder(): boolean;
    isParentOf(node: JQTreeNode): boolean;
    iterate(callback: (node: JQTreeNode, level: number) => boolean): void;
    load_on_demand: boolean;

    name: string;

    parent: JQTreeNode | null;
}

type JQTreeNodeData = JQTreeNodeRecord | string;

type JQTreeNodeId = number | string;

interface JQTreeNodeRecord {
    [key: string]: unknown;
    children?: JQTreeNodeData[];
    id?: JQTreeNodeId;
}

interface JQTreeOptions {
    animationSpeed?: number | string;
    ariaLabel?: string;
    ariaLabelledBy?: string;
    autoEscape?: boolean;
    autoOpen?: boolean | number | string;
    buttonLeft?: boolean;
    closedIcon?: HTMLElement | JQuery | string;
    data?: JQTreeNodeData[];
    dataFilter?: (data: JQTreeNodeData[]) => JQTreeNodeData[];
    dataUrl?: ((node?: JQTreeNode) => string) | string;
    dragAndDrop?: boolean;
    keyboardSupport?: boolean;
    multiSelect?: boolean;
    nodeClass?: any;
    onCanMove?: (node: JQTreeNode) => boolean;
    onCanMoveTo?: (
        movedNode: JQTreeNode,
        targetNode: JQTreeNode,
        position: JQTreePosition,
    ) => boolean;
    onCanSelectNode?: (node: JQTreeNode) => boolean;
    onCreateLi?: (node: JQTreeNode, el: JQuery, isSelected: boolean) => void;
    onDragMove?: (node: JQTreeNode, event: Event | Touch) => void;
    onDragStop?: (node: JQTreeNode, event: Event | Touch) => void;
    onGetStateFromStorage?: () => string;
    onIsMoveHandle?: (el: JQuery) => boolean;
    onLoadFailed?: (params: { error?: unknown; response?: Response }) => void;
    onLoading?: (
        isLoading: boolean,
        node: JQTreeNode | undefined,
        $el: JQuery,
    ) => void;
    onSetStateFromStorage?: (data: string) => void;
    openedIcon?: HTMLElement | JQuery | string;
    openFolderDelay?: false | number;
    rtl?: boolean;
    saveState?: boolean | string;
    selectable?: boolean;
    showEmptyFolder?: boolean;
    slide?: boolean;
    startDndDelay?: number;
    tabIndex?: number;
    useContextMenu?: boolean;
}

interface JQTreePlugin {
    (options?: JQTreeOptions): JQuery;
    (
        behavior: "addNodeAfter",
        newNodeInfo: JQTreeNodeData,
        existingNode: JQTreeNode,
    ): JQTreeNode | null;
    (
        behavior: "addNodeBefore",
        newNodeInfo: JQTreeNodeData,
        existingNode: JQTreeNode,
    ): JQTreeNode | null;
    (
        behavior: "addParentNode",
        newNodeInfo: JQTreeNodeData,
        existingNode: JQTreeNode,
    ): JQTreeNode | null;
    (
        behavior: "addToSelection",
        node: JQTreeNode,
        mustSetFocus?: boolean,
    ): JQuery;
    (
        behavior: "appendNode",
        newNodeInfo: JQTreeNodeData,
        parentNode?: JQTreeNode,
    ): JQTreeNode;
    (behavior: "closeNode", node: JQTreeNode, slide?: boolean): JQuery;
    (behavior: "destroy"): void;
    (
        behavior: "getNodeByCallback",
        callback: (node: JQTreeNode) => boolean,
    ): JQTreeNode | null;
    (
        behavior: "getNodeByHtmlElement",
        element: Element | JQuery,
    ): JQTreeNode | null;
    (behavior: "getNodeById", id: JQTreeNodeId): JQTreeNode | null;
    (behavior: "getNodeByName", name: string): JQTreeNode | null;
    (behavior: "getNodeByNameMustExist", name: string): JQTreeNode;
    (behavior: "getNodesByProperty", key: string, value: unknown): JQTreeNode[];
    (behavior: "getSelectedNode"): false | JQTreeNode;
    (behavior: "getSelectedNodes"): JQTreeNode[];
    (behavior: "getState"): JQTreeSavedState | null;
    (behavior: "getStateFromStorage"): JQTreeNode | null;
    (behavior: "getTree"): JQTreeNode;
    (behavior: "getVersion"): string;
    (behavior: "isDragging"): boolean;
    (behavior: "isNodeSelected", node: JQTreeNode): boolean;
    (
        behavior: "loadData",
        data: JQTreeNodeData[],
        parentNode?: JQTreeNode,
    ): JQuery;
    (
        behavior: "loadDataFromUrl",
        param1?: JQTreeNode | null | string,
        param2?: (() => void) | JQTreeNode,
        param3?: () => void,
    ): JQuery;
    (behavior: "moveDown"): JQuery;
    (
        behavior: "moveNode",
        node: JQTreeNode,
        targetNode: JQTreeNode,
        position: JQTreePosition,
    ): JQuery;
    (behavior: "moveUp"): JQuery;
    (behavior: "openNode", node: JQTreeNode): JQuery;
    (behavior: "openNode", node: JQTreeNode, slide: boolean): JQuery;
    (
        behavior: "openNode",
        node: JQTreeNode,
        onFinished: (node: JQTreeNode) => void,
    ): JQuery;
    (
        behavior: "openNode",
        node: JQTreeNode,
        slide: boolean,
        onFinished?: (node: JQTreeNode) => void,
    ): JQuery;
    (
        behavior: "prependNode",
        newNodeInfo: JQTreeNodeData,
        parentNode?: JQTreeNode,
    ): JQTreeNode;
    (behavior: "refresh"): JQuery;
    (behavior: "reload", onFinished?: () => void): JQuery;
    (behavior: "removeFromSelection", node: JQTreeNode): JQuery;
    (behavior: "removeNode", node: JQTreeNode): JQuery;
    (behavior: "scrollToNode", node: JQTreeNode): JQuery;
    (
        behavior: "selectNode",
        node: JQTreeNode | null,
        optionsParam?: JQTreeSelectNodeOptions,
    ): JQuery;
    (
        behavior: "setOption",
        option: JQTreeChangeableOption,
        value: unknown,
    ): JQuery;
    (behavior: "setState", options: Record<string, unknown>): JQuery;
    (behavior: "toggle", node: JQTreeNode, slideParam?: boolean): JQuery;
    (behavior: "toJson"): string;
    (behavior: "updateNode", node: JQTreeNode, data: JQTreeNodeData): JQuery;
}

type JQTreePosition = "after" | "before" | "inside";

interface JQTreeSavedState {
    open_nodes: JQTreeNodeId[];
    selected_node: JQTreeNodeId[];
}

interface JQTreeSelectNodeOptions {
    mustSetFocus?: boolean;
    mustToggle?: boolean;
}

interface JQuery {
    tree: JQTreePlugin;
}

// Types the jqTree events in `$tree.on("tree.select", handler)`.
declare namespace JQuery {
    type _JQTreeEventMap<TDelegateTarget, TData, TCurrentTarget, TTarget> = {
        [Name in keyof JQTreeEventProperties]: JQTreeEventProperties[Name] &
            TriggeredEvent<TDelegateTarget, TData, TCurrentTarget, TTarget>;
    };

    interface TypeToTriggeredEventMap<
        TDelegateTarget,
        TData,
        TCurrentTarget,
        TTarget,
    > extends _JQTreeEventMap<
        TDelegateTarget,
        TData,
        TCurrentTarget,
        TTarget
    > {}
}
