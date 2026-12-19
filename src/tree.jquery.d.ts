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

interface JQTreeNode {
    [key: string]: unknown;
    children: JQTreeNode[];
    element?: HTMLElement;
    id?: JQTreeNodeId;
    is_open: boolean;
    iterate(callback: (node: JQTreeNode, level: number) => boolean): void;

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
    (behavior: "addToSelection", node: JQTreeNode, mustSetFocus?: boolean): JQuery;
    (behavior: "appendNode", newNodeInfo: JQTreeNodeData, parentNode?: JQTreeNode): JQTreeNode;
    (behavior: "closeNode", node: JQTreeNode, slide?: boolean): JQuery;
    (behavior: "destroy"): void;
    (
        behavior: "getNodeByCallback",
        callback: (node: JQTreeNode) => boolean,
    ): JQTreeNode | null;
    (behavior: "getNodeByHtmlElement", element: Element | JQuery): JQTreeNode | null;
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
    (behavior: "loadData", data: JQTreeNodeData[], parentNode?: JQTreeNode): JQuery;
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
    (behavior: "prependNode", newNodeInfo: JQTreeNodeData, parentNode?: JQTreeNode): JQTreeNode;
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
    (behavior: "setOption", option: JQTreeChangeableOption, value: unknown): JQuery;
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