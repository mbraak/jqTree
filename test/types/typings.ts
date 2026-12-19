/*
 * Type tests for src/tree.jquery.d.ts, run with `pnpm tsc`. This file is only
 * type-checked, never run.
 *
 * - A line that must compile is plain code.
 * - A line that must not compile has `// @ts-expect-error` above it. If it
 *   starts to compile, tsc reports the directive as unused.
 * - `expectType<Equal<A, B>>()` checks that a type is exactly B.
 */

type Equal<A, B> =
    (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2
        ? true
        : false;

const expectType = <_T extends true>() => undefined;

const $tree = $("#tree1");

// ---- Options ---------------------------------------------------------------

$tree.tree({
    data: [{ children: [{ name: "child" }], id: 1, name: "node1" }, "node2"],
});

$tree.tree({
    // dataUrl gets the node that is loaded on demand, or nothing for the
    // whole tree.
    dataUrl: (node) => {
        expectType<Equal<typeof node, JQTreeNode | undefined>>();
        return node ? `/nodes/${String(node.id)}` : "/nodes";
    },
});

$tree.tree({ dataUrl: "/nodes" });

$tree.tree({
    onCanMove: (node) => node.name !== "",
    onCanMoveTo: (movedNode, targetNode, position) => {
        expectType<Equal<typeof movedNode, JQTreeNode>>();
        expectType<Equal<typeof targetNode, JQTreeNode>>();
        expectType<Equal<typeof position, "after" | "before" | "inside">>();
        return position === "inside";
    },
});

$tree.tree({
    onCanMoveTo: (_movedNode, _targetNode, position) =>
        // @ts-expect-error not a position
        position === "middle",
});

$tree.tree({
    closedIcon: document.createElement("span"),
    onCreateLi: (node, $li, isSelected) => {
        expectType<Equal<typeof node, JQTreeNode>>();
        expectType<Equal<typeof $li, JQuery>>();
        expectType<Equal<typeof isSelected, boolean>>();
    },
    openedIcon: "&minus;",
});

$tree.tree({
    onLoadFailed: ({ error, response }) => {
        expectType<Equal<typeof error, unknown>>();
        expectType<Equal<typeof response, Response | undefined>>();
    },
    onLoading: (isLoading, node, $el) => {
        expectType<Equal<typeof isLoading, boolean>>();
        // undefined while the whole tree loads
        expectType<Equal<typeof node, JQTreeNode | undefined>>();
        expectType<Equal<typeof $el, JQuery>>();
    },
});

$tree.tree({ autoOpen: 1, saveState: "tree1" });

// @ts-expect-error unknown option
$tree.tree({ noSuchOption: true });

// @ts-expect-error data is an array
$tree.tree({ data: { name: "node1" } });

// ---- Methods ---------------------------------------------------------------

const node = $tree.tree("getNodeById", 1);
expectType<Equal<typeof node, JQTreeNode | null>>();

$tree.tree("getNodeById", "abc");

// @ts-expect-error an id is a number or a string
$tree.tree("getNodeById", document.body);

expectType<Equal<ReturnType<typeof getSelectedNode>, false | JQTreeNode>>();
function getSelectedNode() {
    return $tree.tree("getSelectedNode");
}

expectType<Equal<typeof selectedNodes, JQTreeNode[]>>();
const selectedNodes = $tree.tree("getSelectedNodes");

expectType<Equal<typeof json, string>>();
const json = $tree.tree("toJson");

const state = $tree.tree("getState");
if (state) {
    expectType<Equal<typeof state.open_nodes, JQTreeNodeId[]>>();
}

if (node) {
    const child = $tree.tree("appendNode", { id: 2, name: "child" }, node);
    expectType<Equal<typeof child, JQTreeNode>>();

    $tree.tree("appendNode", "child");
    $tree.tree("prependNode", { name: "first" }, node);
    $tree.tree("addNodeAfter", { name: "after" }, node);
    $tree.tree("addNodeBefore", { name: "before" }, node);
    $tree.tree("addParentNode", { name: "parent" }, node);
    $tree.tree("updateNode", node, "new name");
    $tree.tree("updateNode", node, { name: "new name" });
    $tree.tree("loadData", [{ name: "node" }], node);

    $tree.tree("moveNode", child, node, "after");

    // @ts-expect-error not a position
    $tree.tree("moveNode", child, node, "middle");

    // @ts-expect-error node data is an object or a string
    $tree.tree("appendNode", 3, node);

    $tree.tree("openNode", node);
    $tree.tree("openNode", node, false);
    $tree.tree("openNode", node, (openedNode) => {
        expectType<Equal<typeof openedNode, JQTreeNode>>();
    });

    $tree.tree("selectNode", node, { mustSetFocus: false });
    $tree.tree("selectNode", null);

    expectType<Equal<typeof node.children, JQTreeNode[]>>();
    expectType<Equal<typeof node.parent, JQTreeNode | null>>();
    expectType<Equal<typeof node.is_open, boolean>>();
}

$tree.tree("setOption", "dragAndDrop", true);

// @ts-expect-error rtl can only be set when the tree is created
$tree.tree("setOption", "rtl", true);

// @ts-expect-error unknown method
$tree.tree("noSuchMethod");

// A method call returns the jQuery object, so calls can be chained.
$tree.tree("reload").addClass("loaded");

// ---- Node methods ----------------------------------------------------------

if (node) {
    expectType<Equal<ReturnType<typeof node.getLevel>, number>>();
    expectType<Equal<ReturnType<typeof node.isFolder>, boolean>>();
    expectType<Equal<ReturnType<typeof node.getNextNode>, JQTreeNode | null>>();
    expectType<Equal<ReturnType<typeof node.getData>, JQTreeNodeRecord[]>>();

    node.getNextNode(false);
    node.getData(true);
    node.isParentOf(node);

    // @ts-expect-error unknown method
    node.noSuchMethod();
}

// ---- Events ----------------------------------------------------------------

$tree.on("tree.click", (event) => {
    expectType<Equal<typeof event.node, JQTreeNode>>();
    expectType<Equal<typeof event.click_event, MouseEvent>>();
    event.preventDefault();
});

$tree.on("tree.contextmenu", (event) => {
    expectType<Equal<typeof event.click_event.pageX, number>>();
});

$tree.on("tree.select", (event) => {
    if (event.node) {
        expectType<Equal<typeof event.deselected_node, JQTreeNode | null>>();
    } else {
        // deselected
        expectType<Equal<typeof event.previous_node, JQTreeNode>>();
    }
});

$tree.on("tree.move", (event) => {
    const { move_info: moveInfo } = event;
    expectType<Equal<typeof moveInfo.position, JQTreePosition>>();
    expectType<Equal<typeof moveInfo.previous_parent, JQTreeNode | null>>();
    event.preventDefault();
    moveInfo.do_move();
});

$tree.on("tree.loading_data", (event) => {
    expectType<Equal<typeof event.isLoading, boolean>>();
    expectType<Equal<typeof event.node, JQTreeNode | null>>();
    expectType<Equal<typeof event.$el, JQuery>>();
});

$tree.on("tree.load_data", (event) => {
    expectType<Equal<typeof event.tree_data, JQTreeNodeData[] | undefined>>();
});

$tree.on("tree.load_failed", (event) => {
    expectType<Equal<typeof event.response, Response | undefined>>();
});

$tree.on("tree.open", (event) => {
    // tree.open has no move_info
    expectType<
        Equal<"move_info" extends keyof typeof event ? true : false, false>
    >();
});

// A namespaced event gets a plain jQuery event: @types/jquery takes the part
// before the first dot, "tree", as the event type. Cast it to JQTreeEvent.
$tree.on("tree.open.myPlugin", (event) => {
    const { node } = event as JQTreeEvent<"tree.open">;
    expectType<Equal<typeof node, JQTreeNode>>();
});

// One handler for several events gets a plain jQuery event.
$tree.on("tree.open tree.close", (event) => {
    expectType<
        Equal<
            typeof event,
            JQuery.TriggeredEvent<
                HTMLElement,
                undefined,
                HTMLElement,
                HTMLElement
            >
        >
    >();
});

// Other jQuery events are unchanged.
$tree.on("click", (event) => {
    expectType<Equal<typeof event.pageX, number>>();
});

// For a handler that is declared on its own.
const onMove = (event: JQTreeEvent<"tree.move">) => {
    event.move_info.do_move();
};
$tree.on("tree.move", onMove);
