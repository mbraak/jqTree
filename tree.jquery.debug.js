/*
JqTree 2.1.1

Copyright 2026 Marco Braak

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
@license

*/
var jqtree = (function (exports) {
  'use strict';

  let DEFAULT_CLASS_PREFIX = "tree-element";

  /* Create the class names that the widget puts on the elements it creates.
   * They are all derived from classPrefix, except for the class of the root
   * element and the class that every element gets, which have an option of
   * their own.
   */
  let createClassNames = ({
    classPrefix,
    commonClassName = `${classPrefix}-common`,
    treeClassName = classPrefix
  }) => ({
    _border: `${classPrefix}-border`,
    _circle: `${classPrefix}-circle`,
    _closed: `${classPrefix}-closed`,
    _common: commonClassName,
    _dnd: `${classPrefix}-dnd`,
    _dragging: `${classPrefix}-dragging`,
    _element: `${classPrefix}-element`,
    _folder: `${classPrefix}-folder`,
    _ghost: `${classPrefix}-ghost`,
    _inside: `${classPrefix}-inside`,
    _line: `${classPrefix}-line`,
    _loading: `${classPrefix}-loading`,
    _moving: `${classPrefix}-moving`,
    _rtl: `${classPrefix}-rtl`,
    _selected: `${classPrefix}-selected`,
    _title: `${classPrefix}-title`,
    _titleButtonLeft: `${classPrefix}-title-button-left`,
    _titleButtonRight: `${classPrefix}-title-button-right`,
    _titleFolder: `${classPrefix}-title-folder`,
    _toggler: `${classPrefix}-toggler`,
    _togglerLeft: `${classPrefix}-toggler-left`,
    _togglerRight: `${classPrefix}-toggler-right`,
    _tree: treeClassName
  });

  // The options the loader reads: TreeElement passes its options object.

  // What the loader calls on the tree. TreeElement passes itself.

  class DataLoader {
    constructor(tree, treeElement, classNames, options) {
      this._abortController = new AbortController();
      this._classNames = classNames;
      this._options = options;
      this._tree = tree;
      this._treeElement = treeElement;
    }
    _deinit() {
      this._abortController.abort();
    }
    async _loadFromUrl(url, node) {
      let element = node?.element ?? this._treeElement;
      element.classList.add(this._classNames._loading);

      // Tell screen readers that the children of the folder are loading
      if (node) {
        element.setAttribute("aria-busy", "true");
      }
      this._tree._triggerEvent("tree.loading_data", {
        element,
        node
      });
      let stopLoading = () => {
        element.classList.remove(this._classNames._loading);
        if (node) {
          element.removeAttribute("aria-busy");
        }
        this._tree._triggerEvent("tree.loaded_data", {
          element,
          node
        });
      };
      let handleResponse = async response => {
        if (response.ok) {
          let data = await response.json();
          stopLoading();
          let {
            dataFilter
          } = this._options;
          this._tree.loadData(dataFilter ? dataFilter(data) : data, node);
        } else {
          stopLoading();
          this._tree._triggerEvent("tree.load_failed", {
            response
          });
        }
      };
      let signal = this._abortController.signal;
      url._setSearchParam("_", String(Date.now()));

      // Accept, not Content-Type: the request has no body. A cross-origin request
      // with only an Accept header also needs no CORS preflight.
      return fetch(url._value(), {
        headers: {
          Accept: "application/json"
        },
        signal
      }).then(handleResponse).catch(error => {
        if (this._abortController.signal.aborted) {
          // The request was aborted by deinit.
          return;
        }
        stopLoading();
        this._tree._triggerEvent("tree.load_failed", {
          error
        });
      });
    }
  }

  // Get the top position of the HTML element.
  let getOffsetTop = element => getElementPosition(element)._top;

  // Get the top left position of the HTML element.
  let getElementPosition = element => {
    let rect = element.getBoundingClientRect();
    return {
      _left: rect.x + window.scrollX,
      _top: rect.y + window.scrollY
    };
  };

  function binarySearch(items, compareFn) {
    let low = 0;
    let high = items.length;
    while (low < high) {
      let mid = low + high >> 1;
      let item = items[mid];
      if (item === undefined) {
        return null;
      }
      let compareResult = compareFn(item);
      if (compareResult > 0) {
        high = mid;
      } else if (compareResult < 0) {
        low = mid + 1;
      } else {
        return item;
      }
    }
    return null;
  }

  class DragElement {
    constructor(nodeName, offsetX, offsetY, treeElement, classNames, autoEscape) {
      this._offsetX = offsetX;
      this._offsetY = offsetY;
      this._element = this._createElement(nodeName, autoEscape, classNames);
      treeElement.append(this._element);
    }
    _move(pageX, pageY) {
      this._element.style.left = `${pageX - this._offsetX}px`;
      this._element.style.top = `${pageY - this._offsetY}px`;
    }
    _remove() {
      this._element.remove();
    }
    _createElement(nodeName, autoEscape, classNames) {
      let element = document.createElement("span");
      element.classList.add(classNames._title, classNames._dragging);
      if (autoEscape) {
        element.textContent = nodeName;
      } else {
        // eslint-disable-next-line no-unsanitized/property -- the user opted out of escaping with autoEscape: false
        element.innerHTML = nodeName;
      }
      element.style.position = "absolute";
      return element;
    }
  }

  let iterateVisibleNodes = (tree, {
    _handleAfterOpenFolder: handleAfterOpenFolder,
    _handleClosedFolder: handleClosedFolder,
    _handleFirstNode: handleFirstNode,
    _handleNode: handleNode,
    _handleOpenFolder: handleOpenFolder
  }) => {
    let isFirstNode = true;
    let iterate = (node, nextNode) => {
      let mustIterateInside = (node.is_open === true || !node.element) && node.hasChildren();
      let element = null;

      // Is the element visible?
      if (node.element?.offsetParent) {
        element = node.element;
        if (isFirstNode) {
          handleFirstNode(node);
          isFirstNode = false;
        }
        if (!node.hasChildren()) {
          handleNode(node, nextNode, node.element);
        } else if (node.is_open) {
          if (!handleOpenFolder(node, node.element)) {
            mustIterateInside = false;
          }
        } else {
          handleClosedFolder(node, nextNode, element);
        }
      }
      if (!mustIterateInside) {
        return;
      }
      for (let [i, child] of node.children.entries()) {
        iterate(child, node.children[i + 1] ?? null);
      }
      if (node.is_open && element) {
        handleAfterOpenFolder(node, nextNode);
      }
    };
    iterate(tree, null);
  };

  let generateHitPositions = (tree, currentNode) => {
    let hitPositions = [];
    let lastTop = 0;
    let addHitPosition = (node, position, top) => {
      hitPositions.push({
        _node: node,
        _position: position,
        _top: top
      });
      lastTop = top;
    };
    let handleAfterOpenFolder = (node, nextNode) => {
      // Not called for the current node: handleOpenFolder stops iterating there
      // Dropping the current node after this folder would leave it where it is
      addHitPosition(node, nextNode === currentNode ? null : "after", lastTop);
    };
    let handleClosedFolder = (node, nextNode, element) => {
      let top = getOffsetTop(element);
      if (node === currentNode) {
        // Cannot move after current item
        addHitPosition(node, null, top);
      } else {
        addHitPosition(node, "inside", top);

        // Cannot move before current item
        if (nextNode !== currentNode) {
          addHitPosition(node, "after", top);
        }
      }
    };
    let handleFirstNode = node => {
      if (node !== currentNode && node.element) {
        addHitPosition(node, "before", getOffsetTop(node.element));
      }
    };
    let handleNode = (node, nextNode, element) => {
      let top = getOffsetTop(element);
      let isCurrentNode = node === currentNode;

      // Cannot move inside current item
      addHitPosition(node, isCurrentNode ? null : "inside", top);

      // Cannot move before or after current item
      addHitPosition(node, isCurrentNode || nextNode === currentNode ? null : "after", top);
    };
    let handleOpenFolder = (node, element) => {
      if (node === currentNode) {
        // Cannot move inside current item

        // Dnd over the current element is not possible: add a position with type None for the top and the bottom.
        let top = getOffsetTop(element);
        let height = element.clientHeight;
        addHitPosition(node, null, top);
        if (height > 5) {
          // Subtract 5 pixels to allow more space for the next element.
          addHitPosition(node, null, top + height - 5);
        }

        // Stop iterating
        return false;
      }

      // Cannot move before current item
      if (node.children[0] !== currentNode) {
        addHitPosition(node, "inside", getOffsetTop(element));
      }

      // Continue iterating
      return true;
    };
    iterateVisibleNodes(tree, {
      _handleAfterOpenFolder: handleAfterOpenFolder,
      _handleClosedFolder: handleClosedFolder,
      _handleFirstNode: handleFirstNode,
      _handleNode: handleNode,
      _handleOpenFolder: handleOpenFolder
    });
    return hitPositions;
  };
  let generateHitAreasForGroup = (hitAreas, positionsInGroup, top, bottom) => {
    // limit positions in group
    let positionCount = Math.min(positionsInGroup.length, 4);
    let areaHeight = Math.round((bottom - top) / positionCount);
    let areaTop = top;
    for (let i = 0; i < positionCount; i++) {
      let position = positionsInGroup[i];
      if (position._position) {
        hitAreas.push({
          _bottom: areaTop + areaHeight,
          _node: position._node,
          _position: position._position,
          _top: areaTop
        });
      }
      areaTop += areaHeight;
    }
  };
  let generateHitAreasFromPositions = (hitPositions, treeBottom) => {
    if (!hitPositions.length) {
      return [];
    }
    let previousTop = hitPositions[0]._top;
    let group = [];
    let hitAreas = [];
    for (let position of hitPositions) {
      if (position._top !== previousTop && group.length) {
        generateHitAreasForGroup(hitAreas, group, previousTop, position._top);
        previousTop = position._top;
        group = [];
      }
      group.push(position);
    }
    generateHitAreasForGroup(hitAreas, group, previousTop, treeBottom);
    return hitAreas;
  };
  let generateHitAreas = (tree, currentNode, treeBottom) => generateHitAreasFromPositions(generateHitPositions(tree, currentNode), treeBottom);

  // The options the handler reads: TreeElement passes its options object.

  // What the handler calls on the scroll handler.

  // What the handler calls on the tree. TreeElement passes itself.

  class DragAndDropHandler {
    constructor(tree, scroll, treeElement, classNames, options) {
      this._classNames = classNames;
      this._options = options;
      this._scroll = scroll;
      this._tree = tree;
      this._treeElement = treeElement;
      this._hoveredArea = null;
      this._hitAreas = [];
      this._isDragging = false;
      this._currentItem = null;
      this._dragElement = null;
      this._openFolderTimer = null;
      this._previousGhost = null;
    }
    _mouseCapture(positionInfo) {
      let element = positionInfo._target;
      if (!this._mustCaptureElement(element)) {
        return null;
      }
      if (this._options.onIsMoveHandle && !this._options.onIsMoveHandle(element)) {
        return null;
      }
      let nodeElement = this._tree._getNodeElement(element);
      if (nodeElement && this._options.onCanMove && !this._options.onCanMove(nodeElement._node)) {
        nodeElement = null;
      }
      this._currentItem = nodeElement;
      return this._currentItem != null;
    }
    _mouseDrag(positionInfo) {
      if (!this._currentItem || !this._dragElement) {
        return false;
      }
      this._dragElement._move(positionInfo._pageX, positionInfo._pageY);
      let area = this._findHoveredArea(positionInfo._pageX, positionInfo._pageY);
      if (area && this._canMoveToArea(area, this._currentItem)) {
        if (this._hoveredArea !== area) {
          this._hoveredArea = area;

          // If this is a closed folder, start timer to open it
          if (this._mustOpenFolderTimer(area)) {
            this._startOpenFolderTimer(area._node);
          } else {
            this._stopOpenFolderTimer();
          }
          this._updateDropHint();
        }
      } else {
        this._removeDropHint();
        this._stopOpenFolderTimer();
        this._hoveredArea = area;
      }
      if (!area && this._options.onDragMove) {
        this._options.onDragMove(this._currentItem._node, positionInfo._originalEvent);
      }
      return true;
    }
    _mouseStart(positionInfo) {
      if (!this._currentItem) {
        return false;
      }
      this._refresh();
      let {
        _left: left,
        _top: top
      } = getElementPosition(positionInfo._target);
      let node = this._currentItem._node;
      this._dragElement = new DragElement(node.name, positionInfo._pageX - left, positionInfo._pageY - top, this._treeElement, this._classNames, this._options.autoEscape);
      this._isDragging = true;
      this._currentItem._element.classList.add(this._classNames._moving);
      return true;
    }
    _mouseStop(positionInfo) {
      this._moveItem(positionInfo);
      this._clear();
      this._removeHover();
      this._removeDropHint();
      this._removeHitAreas();
      let currentItem = this._currentItem;
      if (this._currentItem) {
        this._currentItem._element.classList.remove(this._classNames._moving);
        this._currentItem = null;
      }
      this._isDragging = false;
      if (!this._hoveredArea && currentItem && this._options.onDragStop) {
        this._options.onDragStop(currentItem._node, positionInfo._originalEvent);
      }
    }
    _refresh() {
      this._removeHitAreas();
      if (!this._currentItem) {
        return;
      }
      let currentNode = this._currentItem._node;
      this._generateHitAreas(currentNode);
      this._currentItem = this._tree._getNodeElementForNode(currentNode);
      if (this._isDragging) {
        this._currentItem._element.classList.add(this._classNames._moving);
      }
    }
    _canMoveToArea(area, currentItem) {
      return this._options.onCanMoveTo ? this._options.onCanMoveTo(currentItem._node, area._node, area._position) : true;
    }
    _clear() {
      if (!this._dragElement) {
        return;
      }
      this._dragElement._remove();
      this._dragElement = null;
    }
    _findHoveredArea(x, y) {
      let dimensions = this._getTreeDimensions();
      if (x < dimensions._left || y < dimensions._top || x > dimensions._right || y > dimensions._bottom) {
        return null;
      }
      return binarySearch(this._hitAreas, area => {
        if (y < area._top) {
          return 1;
        }
        return y > area._bottom ? -1 : 0;
      });
    }
    _generateHitAreas(currentNode) {
      let tree = this._tree.getTree();
      this._hitAreas = tree ? generateHitAreas(tree, currentNode, this._getTreeDimensions()._bottom) : [];
    }
    _getTreeDimensions() {
      // Return the dimensions of the tree. Add a margin to the bottom to allow
      // to drag-and-drop after the last element.
      let treePosition = getElementPosition(this._treeElement);
      let left = treePosition._left + this._scroll._getScrollLeft();
      let top = treePosition._top;
      return {
        _bottom: top + this._treeElement.clientHeight + 16,
        _left: left,
        _right: left + this._treeElement.clientWidth,
        _top: top
      };
    }

    /*
    Move the dragged node to the selected position in the tree.
    */
    _moveItem(positionInfo) {
      if (!(this._currentItem && this._hoveredArea?._position && this._canMoveToArea(this._hoveredArea, this._currentItem))) {
        return;
      }
      let movedNode = this._currentItem._node;
      let targetNode = this._hoveredArea._node;
      let position = this._hoveredArea._position;
      let previousParent = movedNode.parent;
      if (position === "inside") {
        this._hoveredArea._node.is_open = true;
      }
      let doMove = () => {
        let tree = this._tree.getTree();
        if (!tree) {
          return;
        }
        tree.moveNode(movedNode, targetNode, position);
        this._treeElement.textContent = "";
        this._tree._refreshElements(null);
      };
      if (this._tree._triggerEvent("tree.move", {
        moveInfo: {
          doMove,
          movedNode,
          originalEvent: positionInfo._originalEvent,
          position,
          previousParent,
          targetNode
        }
      })) {
        doMove();
      }
    }
    _mustCaptureElement(element) {
      return !["INPUT", "SELECT", "TEXTAREA"].includes(element.nodeName);
    }
    _mustOpenFolderTimer(area) {
      let node = area._node;
      return node.isFolder() && !node.is_open && area._position === "inside";
    }
    _removeDropHint() {
      if (this._previousGhost) {
        this._previousGhost._remove();
      }
    }
    _removeHitAreas() {
      this._hitAreas = [];
    }
    _removeHover() {
      this._hoveredArea = null;
    }
    _startOpenFolderTimer(folder) {
      let openFolder = () => {
        void this._tree.openNode(folder).then(() => {
          this._refresh();
          this._updateDropHint();
        });
      };
      this._stopOpenFolderTimer();
      let openFolderDelay = this._options.openFolderDelay;
      if (openFolderDelay !== false) {
        this._openFolderTimer = window.setTimeout(openFolder, openFolderDelay);
      }
    }
    _stopOpenFolderTimer() {
      if (!this._openFolderTimer) {
        return;
      }
      clearTimeout(this._openFolderTimer);
      this._openFolderTimer = null;
    }
    _updateDropHint() {
      if (!this._hoveredArea) {
        return;
      }

      // remove previous drop hint
      this._removeDropHint();

      // add new drop hint
      let nodeElement = this._tree._getNodeElementForNode(this._hoveredArea._node);
      this._previousGhost = nodeElement._addDropHint(this._hoveredArea._position);
    }
  }

  let isInt = n => Number.isInteger(n);
  let getBoolString = value => value ? "true" : "false";

  /* The open state of a folder is shown on the toggler and on the <li>.
   * These are used both when a folder is rendered and when it is opened or
   * closed, so a rendered folder looks the same as a toggled one.
   */

  let setTogglerOpenState = (toggler, isOpen, classNames, icons) => {
    toggler.classList.toggle(classNames._closed, !isOpen);
    toggler.replaceChildren();
    let iconElement = isOpen ? icons._opened : icons._closed;
    if (iconElement) {
      toggler.append(iconElement.cloneNode(true));
    }
  };
  let setFolderLiOpenState = (li, isOpen, classNames) => {
    li.classList.toggle(classNames._closed, !isOpen);
    li.setAttribute("aria-expanded", getBoolString(isOpen));
  };

  // The options the renderer reads: TreeElement passes its options object.
  // dragAndDrop, multiSelect and tabIndex are read once; after that they
  // change through the setters.

  // What the renderer calls on the tree. TreeElement passes itself.

  /* Renders the tree to html.
   *
   * The children of a closed folder are not rendered. They are rendered when
   * the folder is opened, see renderChildren.
   *
   * The elements are created by cloning templates. A template is a fully
   * built <li> or <ul> with everything that is the same for every node
   * (structure, roles, static classes, the toggler icon). Per node only the
   * parts that differ are set: the title, the aria attributes and the
   * selected and loading classes.
   */
  class ElementsRenderer {
    // The templates are set by updateTemplates

    constructor(tree, htmlElement, classNames, options) {
      this._classNames = classNames;
      this._dragAndDrop = options.dragAndDrop;
      this._htmlElement = htmlElement;
      this._multiSelect = options.multiSelect;
      this._options = options;
      this._tabIndex = options.tabIndex;
      this._tree = tree;
      this._icons = {
        _closed: this._createButtonElement(options.closedIcon ?? "-"),
        _opened: this._createButtonElement(options.openedIcon ?? "+")
      };
      this._updateTemplates();
    }
    _render(fromNode) {
      if (fromNode?.parent) {
        this._renderFromNode(fromNode);
      } else {
        this._renderFromRoot();
      }
    }

    /* Render the children of a rendered folder. Returns the new <ul>, or
     * null when the folder is not rendered or has no children.
     */
    _renderChildren(node) {
      return node.element && node.hasChildren() ? this._createDomElements(node.element, node.children, false, node.getLevel() + 1) : null;
    }
    _renderFromNode(node) {
      if (!node.element) {
        return;
      }
      let currentLi = node.element;
      let newLi = this._createLi(node, node.getLevel());
      currentLi.replaceWith(newLi);
      if (this._mustRenderChildren(node)) {
        this._createDomElements(newLi, node.children, false, node.getLevel() + 1);
      }
    }
    _renderFromRoot() {
      this._htmlElement.textContent = "";
      let tree = this._tree.getTree();
      if (tree) {
        this._createDomElements(this._htmlElement, tree.children, true, 1);
      }
    }

    /* Change dragAndDrop after construction. The rendered lists and the
     * templates for new lists get or lose the dnd class.
     */
    _setDragAndDrop(dragAndDrop) {
      this._dragAndDrop = dragAndDrop;
      this._updateTemplates();
      for (let ul of this._htmlElement.querySelectorAll(`ul.${this._classNames._common}`)) {
        ul.classList.toggle(this._classNames._dnd, dragAndDrop);
      }
    }

    /* Change multiSelect after construction. Only the templates are updated;
     * the tree must be rendered again.
     */
    _setMultiSelect(multiSelect) {
      this._multiSelect = multiSelect;
      this._updateTemplates();
    }

    /* Change tabIndex after construction. The rendered nodes and the
     * templates for new nodes get the new tabindex. The tab stop is updated by
     * TreeElement.updateTabStop.
     */
    _setTabIndex(tabIndex) {
      this._tabIndex = tabIndex;
      this._updateTemplates();
      for (let li of this._htmlElement.querySelectorAll("li[role=treeitem]")) {
        if (tabIndex === undefined) {
          li.removeAttribute("tabindex");
        } else if (!this._multiSelect && li.getAttribute("aria-selected") === "true") {
          li.setAttribute("tabindex", String(tabIndex));
        } else {
          li.setAttribute("tabindex", "-1");
        }
      }
    }
    _attachNodeData(node, li) {
      node.element = li;
      this._tree._setNodeElement(li, node);
    }

    /* Returns the template of a toggler icon; it is cloned for every folder.
     * A string is parsed as html and becomes a fragment, so it can hold
     * entities, text and elements.
     */
    _createButtonElement(value) {
      if (typeof value === "string") {
        let template = document.createElement("template");
        // eslint-disable-next-line no-unsanitized/property -- icon options are documented to accept html
        template.innerHTML = value;
        return template.content;
      }
      return value.nodeType ? value : undefined;
    }
    _createDomElements(element, children, isRootNode, level) {
      let template = isRootNode ? this._rootUlTemplate : this._groupUlTemplate;
      let ul = template.cloneNode();
      element.append(ul);
      for (let child of children) {
        let li = this._createLi(child, level);
        ul.append(li);
        if (this._mustRenderChildren(child)) {
          this._createDomElements(li, child.children, false, level + 1);
        }
      }
      return ul;
    }
    _createFolderLi(node, level, isSelected) {
      let template = node.is_open ? this._openedFolderTemplate : this._closedFolderTemplate;
      let li = template.cloneNode(true);
      if (isSelected) {
        li.classList.add(this._classNames._selected);
      }

      // li > div > [toggler], title span, [toggler]
      let div = li.firstChild;
      let titleSpan = div.childNodes[this._options.buttonLeft ? 1 : 0];
      this._fillNode(li, titleSpan, node.name, isSelected, level);
      if (node.is_loading) {
        li.classList.add(this._classNames._loading);
        li.setAttribute("aria-busy", "true");
      }
      return li;
    }

    /* Template for a folder <li>:
     *   li > div > [toggler], title span, [toggler]
     * The toggler icon and the aria-expanded attribute depend on the open
     * state, so there is a template for each.
     */
    _createFolderTemplate(isOpen) {
      let li = this._createLiTemplate(`${this._classNames._common} ${this._classNames._folder}`);
      setFolderLiOpenState(li, isOpen, this._classNames);
      let div = li.firstChild;

      // The toggler is hidden from screen readers: the icon is decoration, and
      // aria-expanded on the treeitem has the open state.
      let toggler = document.createElement("span");
      toggler.className = this._getButtonClasses();
      toggler.setAttribute("aria-hidden", "true");
      setTogglerOpenState(toggler, isOpen, this._classNames, this._icons);
      if (this._options.buttonLeft) {
        div.append(toggler);
      }

      // title span
      div.append(this._createTitleSpanTemplate(true));
      if (!this._options.buttonLeft) {
        div.append(toggler);
      }
      return li;
    }

    /* Create the <li> element
     * Attach it to node.element.
     * Call onCreateLi
     */
    _createLi(node, level) {
      let isSelected = this._tree.isNodeSelected(node);
      let mustShowFolder = node.isFolder() || node.isEmptyFolder && this._options.showEmptyFolder;
      let li = mustShowFolder ? this._createFolderLi(node, level, isSelected) : this._createNodeLi(node, level, isSelected);
      this._attachNodeData(node, li);
      if (this._options.onCreateLi) {
        this._options.onCreateLi(node, li, isSelected);
      }
      return li;
    }

    /*
    Create the outer part of a <li> template: li > div
    The li is the treeitem, so the ul of its children is inside the treeitem.
    */
    _createLiTemplate(liClasses) {
      let li = document.createElement("li");
      li.className = liClasses;
      li.setAttribute("role", "treeitem");

      // Only a multiselect tree marks the nodes that are not selected
      if (this._multiSelect) {
        li.setAttribute("aria-selected", "false");
      }

      // Every node is focusable, but only the tab stop is in the tab order
      if (this._tabIndex !== undefined) {
        li.setAttribute("tabindex", "-1");
      }
      let div = document.createElement("div");
      div.className = `${this._classNames._element} ${this._classNames._common}`;
      div.setAttribute("role", "none");
      li.append(div);
      return li;
    }
    _createNodeLi(node, level, isSelected) {
      let li = this._nodeTemplate.cloneNode(true);
      if (isSelected) {
        li.classList.add(this._classNames._selected);
      }

      // li > div > title span
      let div = li.firstChild;
      let titleSpan = div.firstChild;
      this._fillNode(li, titleSpan, node.name, isSelected, level);
      return li;
    }

    /*
    Template for a <li> without children: li > div > title span
    */
    _createNodeTemplate() {
      let li = this._createLiTemplate(this._classNames._common);
      let div = li.firstChild;
      div.append(this._createTitleSpanTemplate(false));
      return li;
    }
    _createTitleSpanTemplate(isFolder) {
      let titleSpan = document.createElement("span");
      let classes = `${this._classNames._title} ${this._classNames._common}`;
      if (isFolder) {
        classes += ` ${this._classNames._titleFolder}`;
      }
      classes += ` ${this._options.buttonLeft ? this._classNames._titleButtonLeft : this._classNames._titleButtonRight}`;
      titleSpan.className = classes;
      return titleSpan;
    }
    _createUlTemplate(isRootNode) {
      let classString;
      let role;
      if (isRootNode) {
        classString = this._classNames._tree;
        role = "tree";
        if (this._options.rtl) {
          classString += ` ${this._classNames._rtl}`;
        }
      } else {
        classString = "";
        role = "group";
      }
      if (this._dragAndDrop) {
        classString += ` ${this._classNames._dnd}`;
      }
      let ul = document.createElement("ul");
      ul.className = `${this._classNames._common} ${classString}`;
      ul.setAttribute("role", role);
      if (isRootNode) {
        if (this._options.ariaLabel !== undefined) {
          ul.setAttribute("aria-label", this._options.ariaLabel);
        }
        if (this._options.ariaLabelledBy !== undefined) {
          ul.setAttribute("aria-labelledby", this._options.ariaLabelledBy);
        }
        if (this._multiSelect) {
          ul.setAttribute("aria-multiselectable", "true");
        }
      }
      return ul;
    }

    /*
    Set the parts of a cloned li and title span that differ per node
    */
    _fillNode(li, titleSpan, nodeName, isSelected, level) {
      li.setAttribute("aria-level", String(level));
      if (isSelected) {
        li.setAttribute("aria-selected", "true");
        let tabIndex = this._tabIndex;

        // With multiSelect the tab stop is the active node, see updateTabStop
        if (tabIndex !== undefined && !this._multiSelect) {
          li.setAttribute("tabindex", String(tabIndex));
        }
      }
      if (this._options.autoEscape) {
        titleSpan.textContent = nodeName;
      } else {
        // eslint-disable-next-line no-unsanitized/property -- the user opted out of escaping with autoEscape: false
        titleSpan.innerHTML = nodeName;
      }

      // The treeitem is named by its title, without the html when autoEscape
      // is false. Otherwise the name would contain everything in the row.
      li.setAttribute("aria-label", titleSpan.textContent);
    }
    _getButtonClasses() {
      let classes = [this._classNames._toggler, this._classNames._common];
      if (this._options.buttonLeft) {
        classes.push(this._classNames._togglerLeft);
      } else {
        classes.push(this._classNames._togglerRight);
      }
      return classes.join(" ");
    }

    /*
    The children of a closed folder are rendered when it is opened
    */
    _mustRenderChildren(node) {
      return node.hasChildren() && node.is_open === true;
    }

    // Create the templates from the current options
    _updateTemplates() {
      this._closedFolderTemplate = this._createFolderTemplate(false);
      this._groupUlTemplate = this._createUlTemplate(false);
      this._nodeTemplate = this._createNodeTemplate();
      this._openedFolderTemplate = this._createFolderTemplate(true);
      this._rootUlTemplate = this._createUlTemplate(true);
    }
  }

  // The options the key handler reads: TreeElement passes its options object.

  // What the key handler calls on the selection: the SelectNodeHandler.

  // What the key handler calls on the tree. TreeElement passes itself.

  /* The keys move from the selected node and select the node they move to.
   * With multiSelect they move from the focused node and only move the focus;
   * Space adds the focused node to the selection or removes it.
   */

  class KeyHandler {
    // Whether the keydown listener is added. setKeyboardSupport changes it.

    constructor(tree, selection, options) {
      let keyboardSupport = options.keyboardSupport;
      this._tree = tree;
      this._selection = selection;
      this._keyboardSupport = keyboardSupport;
      this._options = options;
      if (keyboardSupport) {
        document.addEventListener("keydown", this._handleKeyDown);
      }
    }
    _deinit() {
      if (this._keyboardSupport) {
        document.removeEventListener("keydown", this._handleKeyDown);
      }
    }
    _moveDown() {
      return this._goToNode(this._getCurrentNode()?.getNextVisibleNode());
    }
    _moveUp() {
      return this._goToNode(this._getCurrentNode()?.getPreviousVisibleNode());
    }

    // Change keyboardSupport after construction
    _setKeyboardSupport(keyboardSupport) {
      if (keyboardSupport === this._keyboardSupport) {
        return;
      }
      this._keyboardSupport = keyboardSupport;
      if (keyboardSupport) {
        document.addEventListener("keydown", this._handleKeyDown);
      } else {
        document.removeEventListener("keydown", this._handleKeyDown);
      }
    }

    // Activate the node, for example to open its edit page.
    _activate(node, originalEvent) {
      this._tree._triggerEvent("tree.activate", {
        node,
        originalEvent
      });
      return true;
    }

    // No node is selected. These keys select the focused node, which is
    // usually the first node, see TreeElement.updateTabStop.
    _getCurrentNode() {
      return this._options.multiSelect ? this._tree._getActiveNode() : this._tree.getSelectedNode();
    }

    // Move to the node: select it, or with multiSelect focus it.
    // Result: there was a node to move to.
    _goToNode(node) {
      if (!node) {
        return false;
      }
      if (this._options.multiSelect) {
        this._tree._focusNode(node);
      } else {
        this._selection._selectSingleNode(node);
      }
      return true;
    }
    _handleArrowKey(key) {
      switch (key) {
        case "ArrowDown":
          {
            return this._moveDown();
          }
        case "ArrowLeft":
          {
            return this._moveLeft();
          }
        case "ArrowRight":
          {
            return this._moveRight();
          }
        case "ArrowUp":
          {
            return this._moveUp();
          }
        default:
          {
            return false;
          }
      }
    }
    _handleKey(key, focusedNode) {
      return this._getCurrentNode() ? this._handleArrowKey(key) : this._handleKeyWithoutSelection(key, focusedNode);
    }
    _handleKeyDown = e => {
      let focusedNode = this._tree._getFocusedNode();
      if (!focusedNode) {
        return;
      }
      let isKeyHandled;
      switch (e.key) {
        case " ":
          {
            isKeyHandled = this._options.multiSelect ? this._toggle(focusedNode) : this._handleKey(e.key, focusedNode);
            break;
          }
        case "End":
          {
            isKeyHandled = this._goToNode(this._tree.getTree()?.getLastChild());
            break;
          }
        case "Enter":
          {
            // Without a selected node, activate the focused node
            isKeyHandled = this._activate(this._options.multiSelect ? focusedNode : this._tree.getSelectedNode() ?? focusedNode, e);
            break;
          }
        case "Home":
          {
            isKeyHandled = this._goToNode(this._tree.getTree()?.children[0]);
            break;
          }
        default:
          {
            isKeyHandled = this._handleKey(e.key, focusedNode);
          }
      }
      if (isKeyHandled) {
        e.preventDefault();
      }
    };
    _handleKeyWithoutSelection(key, focusedNode) {
      switch (key) {
        case " ":
        case "ArrowDown":
        case "ArrowRight":
          {
            return this._goToNode(focusedNode);
          }
        default:
          {
            return false;
          }
      }
    }
    _moveLeft() {
      let currentNode = this._getCurrentNode();

      /* istanbul ignore if */
      if (!currentNode) {
        return false;
      }
      if (currentNode.isFolder() && currentNode.is_open) {
        // Left on an open node closes the node
        void this._tree.closeNode(currentNode);
        return true;
      }
      // Left on a closed or end node moves focus to the node's parent
      return this._goToNode(currentNode.getParent());
    }
    _moveRight() {
      let currentNode = this._getCurrentNode();
      if (currentNode?.isFolder()) {
        // folder node
        if (currentNode.is_open) {
          // Right moves to the first child of an open node
          return this._goToNode(currentNode.getNextVisibleNode());
        }
        // Right expands a closed node
        void this._tree.openNode(currentNode);
        return true;
      }
      return false;
    }
    _toggle(node) {
      this._selection._toggleNodeInSelection(node);
      return true;
    }
  }

  let getPositionInfoFromMouseEvent = e => ({
    _originalEvent: e,
    _pageX: e.pageX,
    _pageY: e.pageY,
    _target: e.target
  });
  let getPositionInfoFromTouch = (touch, e) => ({
    _originalEvent: e,
    _pageX: touch.pageX,
    _pageY: touch.pageY,
    _target: touch.target
  });

  // The options the handler reads: TreeElement passes its options object.

  // What the handler calls on the tree. TreeElement passes itself.

  class MouseHandler {
    // Aborting removes the listeners on the element

    constructor(tree, element, classNames, options) {
      this._abortController = new AbortController();
      this._classNames = classNames;
      this._options = options;
      this._tree = tree;
      let {
        signal
      } = this._abortController;
      element.addEventListener("click", this._handleClick, {
        signal
      });
      element.addEventListener("dblclick", this._handleDblclick, {
        signal
      });
      element.addEventListener("mousedown", this._mouseDown, {
        passive: false,
        signal
      });
      element.addEventListener("touchstart", this._touchStart, {
        passive: false,
        signal
      });
      if (options.useContextMenu) {
        element.addEventListener("contextmenu", this._handleContextmenu, {
          signal
        });
      }
      this._isMouseStarted = false;
      this._mouseDelayTimer = null;
      this._isMouseDelayMet = false;
      this._mouseDownInfo = null;
    }
    _deinit() {
      this._abortController.abort();
      this._removeMouseMoveEventListeners();
    }
    _getClickTarget(element) {
      let button = element.closest(`.${this._classNames._toggler}`);
      if (button) {
        let node = this._tree.getNode(button);
        if (node) {
          return {
            _node: node,
            _type: "button"
          };
        }
      } else {
        let treeElement = element.closest(`.${this._classNames._element}`);
        if (treeElement) {
          let node = this._tree.getNode(treeElement);
          if (node) {
            return {
              _node: node,
              _type: "label"
            };
          }
        }
      }
      return null;
    }
    _handleClick = e => {
      if (!e.target) {
        return;
      }
      let clickTarget = this._getClickTarget(e.target);
      if (!clickTarget) {
        return;
      }
      switch (clickTarget._type) {
        case "button":
          {
            void this._tree.toggle(clickTarget._node);
            e.preventDefault();
            e.stopPropagation();
            break;
          }
        case "label":
          {
            if (this._tree._triggerEvent("tree.click", {
              node: clickTarget._node,
              originalEvent: e
            })) {
              this._tree._clickTitle(clickTarget._node);
            }
            break;
          }
      }
    };
    _handleContextmenu = e => {
      if (!e.target) {
        return;
      }
      let div = e.target.closest(`ul.${this._classNames._tree} .${this._classNames._element}`);
      if (!div) {
        return;
      }
      let node = this._tree.getNode(div);
      if (!node) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      this._tree._triggerEvent("tree.contextmenu", {
        node,
        originalEvent: e
      });
    };
    _handleDblclick = e => {
      if (!e.target) {
        return;
      }
      let clickTarget = this._getClickTarget(e.target);
      if (clickTarget?._type === "label") {
        this._tree._triggerEvent("tree.dblclick", {
          node: clickTarget._node,
          originalEvent: e
        });
      }
    };
    _handleMouseDown(positionInfo) {
      // We may have missed mouseup (out of window)
      if (this._isMouseStarted) {
        this._handleMouseUp(positionInfo);
      }
      this._mouseDownInfo = positionInfo;
      if (!this._tree._mouseCapture(positionInfo)) {
        return false;
      }
      this._handleStartMouse();
      return true;
    }
    _handleMouseMove(e, positionInfo) {
      if (this._isMouseStarted) {
        this._tree._mouseDrag(positionInfo);
        if (e.cancelable) {
          e.preventDefault();
        }
        return;
      }
      if (!this._isMouseDelayMet) {
        return;
      }
      if (this._mouseDownInfo) {
        this._isMouseStarted = this._tree._mouseStart(this._mouseDownInfo);
      }
      if (this._isMouseStarted) {
        this._tree._mouseDrag(positionInfo);
        if (e.cancelable) {
          e.preventDefault();
        }
      } else {
        this._handleMouseUp(positionInfo);
      }
    }
    _handleMouseUp(positionInfo) {
      this._removeMouseMoveEventListeners();
      this._isMouseDelayMet = false;
      this._mouseDownInfo = null;
      if (!this._isMouseStarted) {
        return;
      }
      this._isMouseStarted = false;
      this._tree._mouseStop(positionInfo);
    }
    _handleStartMouse() {
      document.addEventListener("mousemove", this._mouseMove, {
        passive: false
      });
      document.addEventListener("touchmove", this._touchMove, {
        passive: false
      });
      document.addEventListener("mouseup", this._mouseUp, {
        passive: false
      });
      document.addEventListener("touchend", this._touchEnd, {
        passive: false
      });
      let mouseDelay = this._options.startDndDelay ?? 0;
      if (mouseDelay) {
        this._startMouseDelayTimer(mouseDelay);
      } else {
        this._isMouseDelayMet = true;
      }
    }
    _mouseDown = e => {
      // Left mouse button?
      if (e.button !== 0) {
        return;
      }
      let result = this._handleMouseDown(getPositionInfoFromMouseEvent(e));
      if (result && e.cancelable) {
        e.preventDefault();
      }
    };
    _mouseMove = e => {
      this._handleMouseMove(e, getPositionInfoFromMouseEvent(e));
    };
    _mouseUp = e => {
      this._handleMouseUp(getPositionInfoFromMouseEvent(e));
    };
    _removeMouseMoveEventListeners() {
      document.removeEventListener("mousemove", this._mouseMove);
      document.removeEventListener("touchmove", this._touchMove);
      document.removeEventListener("mouseup", this._mouseUp);
      document.removeEventListener("touchend", this._touchEnd);
    }
    _startMouseDelayTimer(mouseDelay) {
      if (this._mouseDelayTimer) {
        clearTimeout(this._mouseDelayTimer);
      }
      this._mouseDelayTimer = window.setTimeout(() => {
        if (this._mouseDownInfo) {
          this._isMouseDelayMet = true;
        }
      }, mouseDelay);
      this._isMouseDelayMet = false;
    }
    _touchEnd = e => {
      if (e.touches.length > 1) {
        return;
      }
      let touch = e.touches[0];
      if (!touch) {
        return;
      }
      this._handleMouseUp(getPositionInfoFromTouch(touch, e));
    };
    _touchMove = e => {
      if (e.touches.length > 1) {
        return;
      }
      let touch = e.touches[0];
      if (!touch) {
        return;
      }
      this._handleMouseMove(e, getPositionInfoFromTouch(touch, e));
    };
    _touchStart = e => {
      if (e.touches.length > 1) {
        return;
      }
      let touch = e.touches[0];
      if (!touch) {
        return;
      }
      this._handleMouseDown(getPositionInfoFromTouch(touch, e));
    };
  }

  let isNodeRecordWithChildren = data => typeof data === "object" && "children" in data && Array.isArray(data.children);

  /**
   * @groupDescription Properties
   * Any other key in the node data is copied onto the node, so
   * `{ name: "node1", color: "green" }` gives you `node.color`.
   *
   * @groupDescription Searching
   * These work on any node, and search that node's subtree. Called on the root
   * node, they search the whole tree—which is what the tree's own methods of
   * the same name do.
   *
   * @groupDescription Changing the tree
   * ::: warning
   * These methods change the data without re-rendering. The tree's
   * [methods](/reference/methods)—`appendNode`, `removeNode`, `moveNode` and
   * friends—do the same and refresh the display, so prefer those. If you do
   * use these, call `tree.refresh()` afterwards.
   * :::
   */
  class Node {
    /**
    @hidden
    */

    /**
    The child nodes.
    */
    children;
    /** The `li` element, once the node is rendered. Nodes inside a closed
     * folder are rendered when the folder is opened. */
    element;
    /**
    The id from the node data.
    */
    id;
    /**
    @hidden
    */
    idMapping;
    /**
    Whether the node's children are being fetched.
    */
    is_loading;
    /**
    Whether the folder is open.
    */
    is_open;
    /**
    Whether the node data had an empty `children` array.
    */
    isEmptyFolder;
    /**
    Whether the children still have to be fetched.
    */
    load_on_demand = false;
    /**
    The label. Also settable from the `label` key in node data.
    */
    name = "";
    /**
    @hidden
    */
    nodeClass;
    /**
    The parent, or `null` for the root node.
    */
    parent;
    /**
    The root node.
    */
    tree;

    /**
    @hidden
    */
    constructor(nodeData = null, isRoot = false, nodeClass = Node) {
      this.isEmptyFolder = nodeData != null && isNodeRecordWithChildren(nodeData) && nodeData.children.length === 0;
      this.setData(nodeData);
      this.children = [];
      this.parent = null;
      this.is_loading = undefined;
      this.is_open ??= undefined;
      if (isRoot) {
        this.idMapping = new Map();
        this.tree = this;
        this.nodeClass = nodeClass;
      } else {
        this.idMapping = undefined;
      }
    }

    /**
     * Adds a sibling after this node.
     *
     * @returns The new node, or `null` when the node has no parent.
     * @group Changing the tree
     */
    addAfter(nodeInfo) {
      return this._addSibling(nodeInfo, 1);
    }

    /**
     * Adds a sibling before this node.
     *
     * @returns The new node, or `null` when the node has no parent.
     * @group Changing the tree
     */
    addBefore(nodeInfo) {
      return this._addSibling(nodeInfo, 0);
    }

    /**
     * Adds an existing `Node` object as the last child.
     *
     * @group Changing the tree
     */
    addChild(node) {
      this.children.push(node);
      node._setParent(this);
    }

    /**
     * Adds an existing `Node` object as a child, at this position in
     * `children`. The index starts at `0`.
     *
     * @group Changing the tree
     */
    addChildAtPosition(node, index) {
      this.children.splice(index, 0, node);
      node._setParent(this);
    }

    /**
    @hidden
    */
    _addNodeToIndex(node) {
      if (node.id != null) {
        this.idMapping?.set(node.id, node);
      }
    }

    /**
     * Inserts a new parent between this node and its current parent. Its
     * siblings move along: the new node takes all children of the current
     * parent, and becomes its only child.
     *
     * @returns The new node, or `null` when the node has no parent.
     * @group Changing the tree
     */
    addParent(nodeInfo) {
      if (this.parent) {
        let newParent = this._createNode(nodeInfo);
        if (this.tree) {
          newParent._setParent(this.tree);
        }
        let originalParent = this.parent;
        for (let child of originalParent.children) {
          newParent.addChild(child);
        }
        originalParent.children = [];
        originalParent.addChild(newParent);
        return newParent;
      }
      return null;
    }

    /**
     * Adds a child at the end.
     *
     * @returns The new node.
     * @group Changing the tree
     */
    append(nodeInfo) {
      let node = this._createNode(nodeInfo);
      this.addChild(node);
      node._loadChildrenFromData(nodeInfo);
      return node;
    }

    /**
     * Returns all nodes in the subtree for which the callback returns
     * `true`.
     *
     * @example
     * ```js
     * const folders = tree.getTree().filter((node) => node.isFolder());
     * ```
     *
     * @group Searching
     */
    filter(f) {
      let result = [];
      this.iterate(node => {
        if (f(node)) {
          result.push(node);
        }
        return true;
      });
      return result;
    }

    /**
     * Returns the position of a child in `children`, or `-1`.
     *
     * @group Inspecting a node
     */
    getChildIndex(node) {
      return this.children.indexOf(node);
    }

    /**
     * Returns the subtree as plain data, ready for `JSON.stringify`.
     * Internal properties (`parent`, `children`, `element`, `tree`,
     * `idMapping`, `nodeClass`, `load_on_demand`, `isEmptyFolder`) are left
     * out. Your own properties are kept.
     *
     * ```js
     * tree.getTree().getData();
     * // [{ name: "node1", id: 1, children: [{ name: "child1", id: 2 }] }]
     * ```
     *
     * @param includeParent - Make the result the node itself rather than its
     * children. Default `false`.
     * @group Reading data back
     */
    getData(includeParent = false) {
      let getDataFromNodes = nodes => {
        return nodes.map(node => {
          let tmpNode = {};
          for (let k in node) {
            if (["children", "element", "idMapping", "isEmptyFolder", "load_on_demand", "nodeClass", "parent", "tree"].includes(k) || !Object.prototype.hasOwnProperty.call(node, k)) {
              continue;
            }
            let v = node[k];
            tmpNode[k] = v;
          }
          if (node.hasChildren()) {
            tmpNode.children = getDataFromNodes(node.children);
          }
          return tmpNode;
        });
      };
      return getDataFromNodes(includeParent ? [this] : this.children);
    }

    /**
     * Returns the last child, or `null`. When that child is an open folder,
     * its own last child, and so on.
     *
     * @group Moving around the tree
     */
    getLastChild() {
      if (this.hasChildren()) {
        let lastChild = this.children[this.children.length - 1];
        return lastChild.hasChildren() && lastChild.is_open ? lastChild.getLastChild() : lastChild;
      }
      return null;
    }

    /**
     * Returns the depth of the node, counting the top level as `1`.
     *
     * @group Inspecting a node
     */
    getLevel() {
      let level = 0;
      let node = this; // eslint-disable-line @typescript-eslint/no-this-alias, unicorn/no-this-assignment

      while (node.parent) {
        level += 1;
        node = node.parent;
      }
      return level;
    }

    /**
     * Returns the next node in the tree, regardless of whether it is
     * visible. `getNextNode(false)` skips the node's own children.
     *
     * @group Moving around the tree
     */
    getNextNode(includeChildren = true) {
      if (includeChildren && this.hasChildren()) {
        return this.children[0] ?? null;
      }
      if (this.parent) {
        let nextSibling = this.getNextSibling();
        return nextSibling ?? this.parent.getNextNode(false);
      }
      return null;
    }

    /**
     * Returns the next sibling, or `null`.
     *
     * @group Moving around the tree
     */
    getNextSibling() {
      return this.parent?.children[this.parent.getChildIndex(this) + 1] ?? null;
    }

    /**
     * Like `getNextNode`, but skipping nodes inside closed folders. This is
     * what the arrow keys use.
     *
     * @group Moving around the tree
     */
    getNextVisibleNode() {
      // Only an open folder has visible children
      return this.getNextNode(Boolean(this.is_open));
    }

    /**
     * Returns the first node for which the callback returns `true`.
     *
     * @group Searching
     */
    getNodeByCallback(callback) {
      let result = null;
      this.iterate(node => {
        if (result) {
          return false;
        }
        if (callback(node)) {
          result = node;
          return false;
        }
        return true;
      });
      return result;
    }

    /**
     * Returns the node with this id. Only available on the root node, which
     * keeps the id index.
     *
     * @group Searching
     */
    getNodeById(nodeId) {
      return this.idMapping?.get(nodeId) ?? null;
    }

    /**
     * Returns the first node with this name.
     *
     * @group Searching
     */
    getNodeByName(name) {
      return this.getNodeByCallback(node => node.name === name);
    }

    /**
     * Like `getNodeByName`, but throws when there is no such node.
     *
     * @group Searching
     */
    getNodeByNameMustExist(name) {
      let node = this.getNodeByName(name);
      if (!node) {
        throw new Error(`Node with name ${name} not found`);
      }
      return node;
    }

    /**
     * Returns all nodes with this property value.
     *
     * @group Searching
     */
    getNodesByProperty(key, value) {
      return this.filter(node => node[key] === value);
    }

    /**
     * Returns the parent, or `null` for a top-level node: the root node is not
     * returned.
     *
     * @group Moving around the tree
     */
    getParent() {
      // Return parent except if it is the root node
      return this.parent?.parent ? this.parent : null;
    }

    /**
     * Returns the previous node in the tree, regardless of whether it is
     * visible.
     *
     * @group Moving around the tree
     */
    getPreviousNode() {
      if (this.parent) {
        let previousSibling = this.getPreviousSibling();
        if (!previousSibling) {
          return this.getParent();
        }
        return previousSibling.hasChildren() ? previousSibling.getLastChild() : previousSibling;
      }
      return null;
    }

    /**
     * Returns the previous sibling, or `null`.
     *
     * @group Moving around the tree
     */
    getPreviousSibling() {
      return this.parent?.children[this.parent.getChildIndex(this) - 1] ?? null;
    }

    /**
     * Like `getPreviousNode`, but skipping nodes inside closed folders.
     * This is what the arrow keys use.
     *
     * @group Moving around the tree
     */
    getPreviousVisibleNode() {
      if (this.parent) {
        let previousSibling = this.getPreviousSibling();
        if (!previousSibling) {
          return this.getParent();
        }
        if (!previousSibling.hasChildren() || !previousSibling.is_open) {
          // Previous sibling
          return previousSibling;
        }
        // Last child of previous sibling
        return previousSibling.getLastChild();
      }
      return null;
    }

    /**
     * Whether the node has children.
     *
     * @group Inspecting a node
     */
    hasChildren() {
      return this.children.length !== 0;
    }

    /**
     * `true` when the node has children, or is marked `load_on_demand`.
     *
     * @group Inspecting a node
     */
    isFolder() {
      return this.hasChildren() || this.load_on_demand;
    }

    /**
     * Whether this node is an ancestor of the other node.
     *
     * @group Inspecting a node
     */
    isParentOf(node) {
      let parent = node.parent;
      while (parent) {
        if (parent === this) {
          return true;
        }
        parent = parent.parent;
      }
      return false;
    }

    /**
     * Walks the subtree, calling the callback with `(node, level)`. Return
     * `false` from the callback to stop descending into that node:
     *
     * ```js
     * tree.getTree().iterate((node, level) => {
     *   console.log(" ".repeat(level) + node.name);
     *   return level <= 2; // don't go deeper than level 2
     * });
     * ```
     *
     * @group Searching
     */
    iterate(callback) {
      let _iterate = (node, level) => {
        for (let child of node.children) {
          let result = callback(child, level);
          if (result && child.hasChildren()) {
            _iterate(child, level + 1);
          }
        }
      };
      _iterate(this, 0);
    }

    /**
     * Replaces the children with new node data.
     *
     * @group Changing the tree
     */
    loadFromData(data) {
      this.removeChildren();
      for (let childData of data) {
        let node = this._createNode(childData);
        this.addChild(node);
        if (isNodeRecordWithChildren(childData)) {
          node.loadFromData(childData.children);
        }
      }
      return this;
    }

    /**
     * Moves a node relative to another node. Called on the root node.
     *
     * @param position - `"before"`, `"after"` or `"inside"`.
     * @returns `false` when the move is impossible, for instance moving a
     * node into its own subtree.
     * @group Changing the tree
     */
    moveNode(movedNode, targetNode, position) {
      if (!movedNode.parent || movedNode.isParentOf(targetNode)) {
        // - Node is parent of target node
        // - Or, parent is empty
        return false;
      }
      movedNode.parent._doRemoveChild(movedNode);
      switch (position) {
        case "after":
        case "before":
          {
            if (targetNode.parent) {
              targetNode.parent.addChildAtPosition(movedNode, targetNode.parent.getChildIndex(targetNode) + (position === "after" ? 1 : 0));
              return true;
            }
            return false;
          }
        case "inside":
          {
            // move inside as first child
            targetNode.addChildAtPosition(movedNode, 0);
            return true;
          }
      }
    }

    /**
     * Adds a child at the start.
     *
     * @returns The new node.
     * @group Changing the tree
     */
    prepend(nodeInfo) {
      let node = this._createNode(nodeInfo);
      this.addChildAtPosition(node, 0);
      node._loadChildrenFromData(nodeInfo);
      return node;
    }

    /**
     * Removes this node from its parent.
     *
     * @group Changing the tree
     */
    remove() {
      if (!this.parent) {
        return;
      }
      this.parent.removeChild(this);
      this.parent = null;
    }

    /**
     * Removes a child and its children.
     *
     * @group Changing the tree
     */
    removeChild(node) {
      // remove children from the index
      node.removeChildren();
      this._doRemoveChild(node);
    }

    /**
     * Removes all children.
     *
     * @group Changing the tree
     */
    removeChildren() {
      this.iterate(child => {
        this.tree?._removeNodeFromIndex(child);
        return true;
      });
      this.children = [];
    }

    /**
    @hidden
    */
    _removeNodeFromIndex(node) {
      if (node.id != null) {
        this.idMapping?.delete(node.id);
      }
    }

    /**
     * Updates the node's properties from node data. `children` and `parent`
     * are ignored. A string sets the name. Existing node values are not
     * removed.
     *
     * @group Changing the tree
     */
    setData(o) {
      if (!o) {
        return;
      }
      if (typeof o === "string") {
        this.name = o;
      } else if (typeof o === "object") {
        for (let key in o) {
          if (!Object.prototype.hasOwnProperty.call(o, key)) {
            continue;
          }
          let value = o[key];
          if (key === "label" || key === "name") {
            // You can use the 'label' key instead of 'name'; this is a legacy feature
            if (typeof value === "string") {
              this.name = value;
            }
          } else if (key !== "children" && key !== "parent") {
            // You can't update the children or the parent using this function
            this[key] = value;
          }
        }
      }
    }

    // Add a sibling at this offset from the node: 0 is before, 1 is after
    _addSibling(nodeInfo, offset) {
      if (!this.parent) {
        return null;
      }
      let node = this._createNode(nodeInfo);
      this.parent.addChildAtPosition(node, this.parent.getChildIndex(this) + offset);
      node._loadChildrenFromData(nodeInfo);
      return node;
    }
    _createNode(nodeData) {
      let nodeClass = this._getNodeClass();
      return new nodeClass(nodeData);
    }
    _doRemoveChild(node) {
      this.children.splice(this.getChildIndex(node), 1);
      this.tree?._removeNodeFromIndex(node);
    }
    _getNodeClass() {
      return this.nodeClass ?? this.tree?.nodeClass ?? Node;
    }

    // Load children data from nodeInfo if it has children
    _loadChildrenFromData(nodeInfo) {
      if (isNodeRecordWithChildren(nodeInfo) && nodeInfo.children.length) {
        this.loadFromData(nodeInfo.children);
      }
    }
    _setParent(parent) {
      this.parent = parent;
      this.tree = parent.tree;
      this.tree?._addNodeToIndex(this);
    }
  }

  class BorderDropHint {
    constructor(element, scrollLeft, classNames) {
      let div = element.querySelector(`:scope > .${classNames._element}`);
      if (!div) {
        this._hint = undefined;
        return;
      }
      let width = Math.max(element.offsetWidth + scrollLeft - 4, 0);
      let height = Math.max(element.clientHeight - 4, 0);
      let hint = document.createElement("span");
      hint.className = classNames._border;
      hint.style.width = `${width}px`;
      hint.style.height = `${height}px`;
      this._hint = hint;
      div.append(this._hint);
    }
    _remove() {
      this._hint?.remove();
    }
  }

  class GhostDropHint {
    constructor(node, element, position, classNames) {
      this._classNames = classNames;
      this._element = element;
      this._node = node;
      this._ghost = this._createGhostElement();
      switch (position) {
        case "after":
          {
            this._moveAfter();
            break;
          }
        case "before":
          {
            this._moveBefore();
            break;
          }
        case "inside":
          {
            if (node.isFolder() && node.is_open) {
              this._moveInsideOpenFolder();
            } else {
              this._moveInside();
            }
          }
      }
    }
    _remove() {
      this._ghost.remove();
    }
    _createGhostElement() {
      let {
        _circle: circle,
        _common: common,
        _ghost: ghostClass,
        _line: line
      } = this._classNames;
      let ghost = document.createElement("li");
      ghost.className = `${common} ${ghostClass}`;
      let circleSpan = document.createElement("span");
      circleSpan.className = `${common} ${circle}`;
      ghost.append(circleSpan);
      let lineSpan = document.createElement("span");
      lineSpan.className = `${common} ${line}`;
      ghost.append(lineSpan);
      return ghost;
    }
    _moveAfter() {
      this._element.after(this._ghost);
    }
    _moveBefore() {
      this._element.before(this._ghost);
    }
    _moveInside() {
      this._element.after(this._ghost);
      this._ghost.classList.add(this._classNames._inside);
    }
    _moveInsideOpenFolder() {
      let childElement = this._node.children[0]?.element;
      if (childElement) {
        childElement.before(this._ghost);
      }
    }
  }

  // The options the node element reads: TreeElement passes its options object.

  // What the node element calls on the scroll handler.

  class NodeElement {
    constructor(node, treeElement, classNames, scroll, options) {
      this._classNames = classNames;
      this._node = node;
      this._options = options;
      this._scroll = scroll;

      // The root node has no element of its own; it uses the tree element.
      this._element = node.element ?? treeElement;
    }
    _addDropHint(position) {
      return this._mustShowBorderDropHint(position) ? new BorderDropHint(this._element, this._scroll._getScrollLeft(), this._classNames) : new GhostDropHint(this._node, this._element, position, this._classNames);
    }
    _deselect() {
      if (!this._isRendered()) {
        return;
      }
      this._element.classList.remove(this._classNames._selected);

      // Only a multiselect tree marks the nodes that are not selected
      if (this._options.multiSelect) {
        this._element.setAttribute("aria-selected", "false");
        return;
      }
      this._element.removeAttribute("aria-selected");

      // Check for null or undefined
      if (this._options.tabIndex != null) {
        this._element.setAttribute("tabindex", "-1");
      }
      this._element.blur();
    }
    _select(mustSetFocus) {
      if (!this._isRendered()) {
        return;
      }
      this._element.classList.add(this._classNames._selected);
      this._element.setAttribute("aria-selected", "true");
      let tabIndex = this._options.tabIndex;

      // Check for null or undefined
      if (tabIndex != null && !this._options.multiSelect) {
        this._element.setAttribute("tabindex", String(tabIndex));
      }
      if (mustSetFocus) {
        this._element.focus();
      }
    }
    _getUl() {
      return this._element.querySelector(":scope > ul");
    }

    /* A node inside a closed folder is not rendered. Its selected and open
     * state is applied when it is rendered.
     */
    _isRendered() {
      return Boolean(this._node.element);
    }
    _mustShowBorderDropHint(position) {
      return position === "inside";
    }
  }

  let getAnimationDuration = duration => {
    if (typeof duration === "number") {
      return duration;
    }
    return duration === "slow" ? 600 : 200;
  };
  let slideDown = (element, animationSpeed) => {
    element.style.display = "block";
    let animation = element.animate([{
      height: "0",
      overflow: "hidden"
    }, {
      height: `${element.scrollHeight}px`,
      overflow: "hidden"
    }], {
      duration: getAnimationDuration(animationSpeed)
    });
    return new Promise(resolve => {
      animation.onfinish = () => {
        resolve();
      };
    });
  };
  let slideUp = (element, animationSpeed) => {
    let animation = element.animate([{
      height: `${element.scrollHeight}px`,
      overflow: "hidden"
    }, {
      height: "0",
      overflow: "hidden"
    }], {
      duration: getAnimationDuration(animationSpeed)
    });
    return new Promise(resolve => {
      animation.onfinish = () => {
        element.style.display = "none";
        resolve();
      };
    });
  };

  // What the folder element calls on the tree. TreeElement passes itself.

  class FolderElement extends NodeElement {
    constructor(node, treeElement, classNames, scroll, options, tree, icons) {
      super(node, treeElement, classNames, scroll, options);
      this._icons = icons;
      this._tree = tree;
    }
    async _close(slide, animationSpeed) {
      if (!this._node.is_open) {
        return;
      }
      this._node.is_open = false;
      if (this._isRendered()) {
        this._setButtonState(false);
        await this._setUlState(this._getUl(), false, slide, animationSpeed);
        this._setElementState(false);
      }
      this._tree._triggerEvent("tree.close", {
        node: this._node
      });
    }
    async _open(slide, animationSpeed) {
      if (this._node.is_open) {
        return;
      }
      this._node.is_open = true;

      // A folder that is not rendered is rendered open when its parent is
      // opened
      if (this._isRendered()) {
        this._setButtonState(true);

        // The children are rendered the first time the folder is opened
        let ul = this._getUl() ?? this._tree._renderChildren(this._node);
        await this._setUlState(ul, true, slide, animationSpeed);
        this._setElementState(true);
      }
      this._tree._triggerEvent("tree.open", {
        node: this._node
      });
    }
    _mustShowBorderDropHint(position) {
      return !this._node.is_open && position === "inside";
    }
    _getButton() {
      return this._element.querySelector(`:scope > .${this._classNames._element} > .${this._classNames._toggler}`);
    }
    _setButtonState(isOpen) {
      setTogglerOpenState(this._getButton(), isOpen, this._classNames, this._icons);
    }
    _setElementState(isOpen) {
      setFolderLiOpenState(this._element, isOpen, this._classNames);
    }
    async _setUlState(ul, isOpen, slide, animationSpeed) {
      if (!ul) {
        return;
      }
      if (slide) {
        await (isOpen ? slideDown : slideUp)(ul, animationSpeed);
      } else {
        ul.style.display = isOpen ? "block" : "none";
      }
    }
  }

  /* The options that setOption can change. The others are read once, in the
   * constructor, so changing them later would have no effect or leave the tree
   * in an inconsistent state.
   */
  let changeableOptions = ["animationSpeed", "dataUrl", "dragAndDrop", "keyboardSupport", "multiSelect", "onCanSelectNode", "selectable", "slide", "startDndDelay", "tabIndex"];

  // Url of a request. A relative url is resolved against the page, like a link
  // or `fetch` would, so it also works when the page is in a subdirectory.

  class RequestUrl {
    constructor(inputUrl) {
      this._url = new URL(inputUrl, document.baseURI);
    }
    _setSearchParam(key, value) {
      this._url.searchParams.set(key, value);
    }
    _value() {
      return this._url.href;
    }
  }

  // The options the handler reads: TreeElement passes its options object.

  // What the handler calls on the selection: the SelectNodeHandler.

  // What the handler calls on the tree. TreeElement passes itself.

  class SaveStateHandler {
    constructor(tree, selection, options) {
      this._tree = tree;
      this._selection = selection;
      this._options = options;
    }
    _getNodeIdToBeSelected() {
      // Without the saveState option there is no state
      let state = this._getStateFromStorage();
      return state?.selected_node ? state.selected_node[0] ?? null : null;
    }
    _getState() {
      let getOpenNodeIds = () => {
        let openNodes = [];
        this._tree.getTree()?.iterate(node => {
          if (node.is_open && node.id != null && node.hasChildren()) {
            openNodes.push(node.id);
          }
          return true;
        });
        return openNodes;
      };
      let getSelectedNodeIds = () => {
        let selectedNodeIds = [];
        for (let node of this._selection._getSelectedNodes()) {
          if (node.id != null) {
            selectedNodeIds.push(node.id);
          }
        }
        return selectedNodeIds;
      };
      return {
        open_nodes: getOpenNodeIds(),
        selected_node: getSelectedNodeIds()
      };
    }
    _getStateFromStorage() {
      if (!this._options.saveState) {
        return null;
      }
      let jsonData = this._loadFromStorage();
      return jsonData ? this._parseState(jsonData) : null;
    }
    _saveState() {
      if (!this._options.saveState) {
        return;
      }
      let state = JSON.stringify(this._getState());
      if (this._options.onSetStateFromStorage) {
        this._options.onSetStateFromStorage(state);
      } else {
        localStorage.setItem(this._getKeyName(), state);
      }
    }

    /*
      Set initial state
      Don't handle nodes that are loaded on demand
       result: must load on demand (boolean)
      */
    _setInitialState(state) {
      let mustLoadOnDemand = state.open_nodes ? this._openInitialNodes(state.open_nodes) : false;
      this._resetSelection();
      if (state.selected_node) {
        this._selectInitialNodes(state.selected_node);
      }
      return mustLoadOnDemand;
    }
    async _setInitialStateOnDemand(state) {
      let nodeIds = state.open_nodes;
      let openNodes = async () => {
        if (!nodeIds) {
          return;
        }
        let newNodesIds = [];
        for (let nodeId of nodeIds) {
          let node = this._tree.getNodeById(nodeId);
          if (node) {
            if (!node.is_loading) {
              if (node.load_on_demand) {
                await loadAndOpenNode(node);
              } else {
                await this._tree.openNode(node, false);
              }
            }
          } else {
            newNodesIds.push(nodeId);
          }
        }
        nodeIds = newNodesIds;
        if (state.selected_node && this._selectInitialNodes(state.selected_node)) {
          this._tree._refreshElements(null);
        }
      };
      let loadAndOpenNode = async node => {
        await this._tree.openNode(node, false);
        await openNodes();
      };
      await openNodes();
    }
    _getKeyName() {
      return typeof this._options.saveState === "string" ? this._options.saveState : "tree";
    }
    _loadFromStorage() {
      return this._options.onGetStateFromStorage ? this._options.onGetStateFromStorage() : localStorage.getItem(this._getKeyName());
    }
    _openInitialNodes(nodeIds) {
      let mustLoadOnDemand = false;
      for (let nodeId of nodeIds) {
        let node = this._tree.getNodeById(nodeId);
        if (node) {
          if (node.load_on_demand) {
            mustLoadOnDemand = true;
          } else {
            node.is_open = true;
          }
        }
      }
      return mustLoadOnDemand;
    }
    _parseState(jsonData) {
      let state = JSON.parse(jsonData);

      // Check if selected_node is an int (instead of an array)
      if (state.selected_node && isInt(state.selected_node)) {
        // Convert to array
        state.selected_node = [state.selected_node];
      }
      return state;
    }
    _resetSelection() {
      let selectedNodes = this._selection._getSelectedNodes();
      for (let node of selectedNodes) {
        this._selection._removeFromSelection(node);
      }
    }

    // result: is a node selected?
    _selectInitialNodes(nodeIds) {
      let isNodeSelected = false;
      for (let nodeId of nodeIds) {
        let node = this._tree.getNodeById(nodeId);
        if (!node) {
          continue;
        }
        this._selection._addToSelection(node);
        isNodeSelected = true;
      }
      return isNodeSelected;
    }
  }

  class ScrollParent {
    constructor(container, refreshHitAreas) {
      this._container = container;
      this._refreshHitAreas = refreshHitAreas;
    }
    _checkHorizontalScrolling(pageX) {
      let newHorizontalScrollDirection = this._getNewHorizontalScrollDirection(pageX);
      if (this._horizontalScrollDirection === newHorizontalScrollDirection) {
        return;
      }
      this._horizontalScrollDirection = newHorizontalScrollDirection;
      if (this._horizontalScrollTimeout != null) {
        window.clearTimeout(this._horizontalScrollTimeout);
      }
      if (newHorizontalScrollDirection) {
        this._horizontalScrollTimeout = window.setTimeout(this._scrollHorizontally.bind(this), 40);
      }
    }
    _checkVerticalScrolling(pageY) {
      let newVerticalScrollDirection = this._getNewVerticalScrollDirection(pageY);
      if (this._verticalScrollDirection === newVerticalScrollDirection) {
        return;
      }
      this._verticalScrollDirection = newVerticalScrollDirection;
      if (this._verticalScrollTimeout != null) {
        window.clearTimeout(this._verticalScrollTimeout);
        this._verticalScrollTimeout = undefined;
      }
      if (newVerticalScrollDirection) {
        this._verticalScrollTimeout = window.setTimeout(this._scrollVertically.bind(this), 40);
      }
    }
    _getScrollLeft() {
      return this._container.scrollLeft;
    }
    _scrollToY(top) {
      this._container.scrollTop = top;
    }
    _stopScrolling() {
      this._horizontalScrollDirection = undefined;
      this._verticalScrollDirection = undefined;
    }
    _scrollHorizontally() {
      if (!this._horizontalScrollDirection) {
        return;
      }
      let distance = this._horizontalScrollDirection === "left" ? -20 : 20;
      this._container.scrollBy({
        behavior: "instant",
        left: distance,
        top: 0
      });
      this._refreshHitAreas();
      setTimeout(this._scrollHorizontally.bind(this), 40);
    }
    _scrollVertically() {
      if (!this._verticalScrollDirection) {
        return;
      }
      let distance = this._verticalScrollDirection === "top" ? -20 : 20;
      this._container.scrollBy({
        behavior: "instant",
        left: 0,
        top: distance
      });
      this._refreshHitAreas();
      setTimeout(this._scrollVertically.bind(this), 40);
    }
  }

  class ContainerScrollParent extends ScrollParent {
    _getNewHorizontalScrollDirection(pageX) {
      let scrollParentOffset = getElementPosition(this._container);
      let containerWidth = this._container.getBoundingClientRect().width;
      let rightEdge = scrollParentOffset._left + containerWidth;
      let leftEdge = scrollParentOffset._left;
      let isNearRightEdge = pageX > rightEdge - 20;
      if (isNearRightEdge) {
        return "right";
      }
      let isNearLeftEdge = pageX < leftEdge + 20;
      return isNearLeftEdge ? "left" : undefined;
    }
    _getNewVerticalScrollDirection(pageY) {
      if (pageY < this._getScrollParentTop()) {
        return "top";
      }
      return pageY > this._getScrollParentBottom() ? "bottom" : undefined;
    }
    _getScrollParentBottom() {
      if (this._scrollParentBottom == null) {
        let containerHeight = this._container.getBoundingClientRect().height;
        this._scrollParentBottom = this._getScrollParentTop() + containerHeight;
      }
      return this._scrollParentBottom;
    }
    _getScrollParentTop() {
      this._scrollParentTop ??= getOffsetTop(this._container);
      return this._scrollParentTop;
    }
  }

  class DocumentScrollParent extends ScrollParent {
    constructor(treeElement, refreshHitAreas) {
      super(document.documentElement, refreshHitAreas);
      this._treeElement = treeElement;
    }
    _scrollToY(top) {
      let treeTop = getOffsetTop(this._treeElement);
      super._scrollToY(top + treeTop);
    }
    _stopScrolling() {
      super._stopScrolling();
      this._documentScrollHeight = undefined;
      this._documentScrollWidth = undefined;
    }
    _getNewHorizontalScrollDirection(pageX) {
      let scrollLeft = this._container.scrollLeft;
      let windowWidth = window.innerWidth;
      let isNearRightEdge = pageX > windowWidth - 20;
      if (isNearRightEdge && this._canScrollRight()) {
        return "right";
      }
      let isNearLeftEdge = pageX - scrollLeft < 20;
      return isNearLeftEdge ? "left" : undefined;
    }
    _getNewVerticalScrollDirection(pageY) {
      let scrollTop = this._container.scrollTop;
      let distanceTop = pageY - scrollTop;
      if (distanceTop < 20) {
        return "top";
      }
      let windowHeight = window.innerHeight;
      return windowHeight - (pageY - scrollTop) < 20 && this._canScrollDown() ? "bottom" : undefined;
    }
    _canScrollDown() {
      return this._container.scrollTop + this._container.clientHeight < this._getDocumentScrollHeight();
    }
    _canScrollRight() {
      return this._container.scrollLeft + this._container.clientWidth < this._getDocumentScrollWidth();
    }
    _getDocumentScrollHeight() {
      // Store the original scroll height because the scroll height can increase when the drag element is moved beyond the scroll height.
      this._documentScrollHeight ??= this._container.scrollHeight;
      return this._documentScrollHeight;
    }
    _getDocumentScrollWidth() {
      // Store the original scroll width because the scroll width can increase when the drag element is moved beyond the scroll width.
      this._documentScrollWidth ??= this._container.scrollWidth;
      return this._documentScrollWidth;
    }
  }

  let isOverflow = overflowValue => overflowValue === "auto" || overflowValue === "scroll";
  let hasOverFlow = element => {
    let style = getComputedStyle(element);
    return isOverflow(style.overflowX) || isOverflow(style.overflowY);
  };
  let getParentWithOverflow = treeElement => {
    if (hasOverFlow(treeElement)) {
      return treeElement;
    }
    let parent = treeElement.parentElement;
    while (parent) {
      if (hasOverFlow(parent)) {
        return parent;
      }
      parent = parent.parentElement;
    }
    return null;
  };
  let createScrollParent = (treeElement, refreshHitAreas) => {
    let container = getParentWithOverflow(treeElement);
    if (container && container.tagName !== "HTML") {
      return new ContainerScrollParent(container, refreshHitAreas);
    }
    return new DocumentScrollParent(treeElement, refreshHitAreas);
  };

  class ScrollHandler {
    constructor(treeElement, refreshHitAreas) {
      this._refreshHitAreas = refreshHitAreas;
      this._scrollParent = undefined;
      this._treeElement = treeElement;
    }
    _checkScrolling(positionInfo) {
      let scrollParent = this._getScrollParent();
      scrollParent._checkVerticalScrolling(positionInfo._pageY);
      scrollParent._checkHorizontalScrolling(positionInfo._pageX);
    }
    _getScrollLeft() {
      return this._getScrollParent()._getScrollLeft();
    }
    _scrollToY(top) {
      this._getScrollParent()._scrollToY(top);
    }
    _stopScrolling() {
      this._getScrollParent()._stopScrolling();
    }
    _getScrollParent() {
      this._scrollParent ??= createScrollParent(this._treeElement, this._refreshHitAreas);
      return this._scrollParent;
    }
  }

  // The options the handler reads. TreeElement passes its own options object,
  // which setOption changes in place.

  // What the handler calls on the tree. TreeElement passes itself.

  class SelectNodeHandler {
    constructor(tree, options) {
      this._options = options;
      this._selectedNodes = new Set();
      this._selectedSingleNode = null;
      this._tree = tree;
    }
    _addToSelection(node) {
      if (node.id == null) {
        this._selectedSingleNode = node;
      } else {
        this._selectedNodes.add(node.id);
      }
    }
    _clear() {
      this._selectedNodes.clear();
      this._selectedSingleNode = null;
    }
    _getSelectedNode() {
      return this._getSelectedNodes()[0] ?? null;
    }
    _getSelectedNodes() {
      if (this._selectedSingleNode) {
        return [this._selectedSingleNode];
      }
      let selectedNodes = [];
      this._selectedNodes.forEach(id => {
        let node = this._tree.getNodeById(id);
        if (node) {
          selectedNodes.push(node);
        }
      });
      return selectedNodes;
    }
    _getSelectedNodesUnder(parent) {
      return this._getSelectedNodes().filter(node => parent.isParentOf(node));
    }
    _isNodeSelected(node) {
      if (node.id != null) {
        return this._selectedNodes.has(node.id);
      }
      return this._selectedSingleNode ? this._selectedSingleNode === node : false;
    }
    _removeFromSelection(node, includeChildren = false) {
      if (node.id == null) {
        if (this._selectedSingleNode === node) {
          this._selectedSingleNode = null;
        }
      } else {
        this._selectedNodes.delete(node.id);
        if (includeChildren) {
          node.iterate(child => {
            if (child.id != null) {
              this._selectedNodes.delete(child.id);
            }
            return true;
          });
        }
      }
    }

    /* Select a single node.
     * Renders the changed elements.
     * Deselects if the node is currently selected (if the mustToggle is on).
     * Deselects the previously selected node.
     * Check if the node is selectable.
     * Saves the state.
     * Options:
     * mustSetFocus: set the focus to the selected node
     * mustToggle: support deselecting the selected node
     */
    _selectSingleNode(node, optionsParam) {
      if (!this._canSelect(node)) {
        return;
      }
      let defaultOptions = {
        mustSetFocus: true,
        mustToggle: true
      };
      let selectOptions = {
        ...defaultOptions,
        ...optionsParam
      };
      let otherSelectedNodes = this._getSelectedNodes().filter(selectedNode => selectedNode !== node);
      if (this._isNodeSelected(node)) {
        if (otherSelectedNodes.length) {
          // Part of a multiple selection: keep only this node selected
          for (let otherNode of otherSelectedNodes) {
            this._deselectNode(otherNode);
          }
          for (let otherNode of otherSelectedNodes) {
            this._tree._triggerEvent("tree.deselect", {
              node: otherNode
            });
          }
        } else if (selectOptions.mustToggle) {
          this._deselectNode(node);
          this._tree._triggerEvent("tree.deselect", {
            node
          });
        }
      } else {
        // tree.select reports the first deselected node; the others, from a
        // multiple selection, get a tree.deselect.
        let [deselectedNode = null, ...alsoDeselectedNodes] = otherSelectedNodes;
        for (let otherNode of otherSelectedNodes) {
          this._deselectNode(otherNode);
        }
        this._addToSelection(node);
        this._tree._openParents(node);
        this._tree._getNodeElementForNode(node)._select(selectOptions.mustSetFocus);
        for (let otherNode of alsoDeselectedNodes) {
          this._tree._triggerEvent("tree.deselect", {
            node: otherNode
          });
        }
        this._tree._triggerEvent("tree.select", {
          deselectedNode,
          node
        });
      }
      this._tree._updateTabStop();
      this._tree._saveState();
    }

    /* Add a node to the selection, or remove it when it is selected, without
     * changing the other selected nodes.
     * Checks if the node is selectable and saves the state.
     */
    _toggleNodeInSelection(node, mustSetFocus = true) {
      if (!this._canSelect(node)) {
        return;
      }
      if (this._isNodeSelected(node)) {
        this._deselectNode(node);
        this._tree._triggerEvent("tree.deselect", {
          node
        });
      } else {
        this._addToSelection(node);
        this._tree._openParents(node);
        this._tree._getNodeElementForNode(node)._select(mustSetFocus);
        this._tree._triggerEvent("tree.select", {
          deselectedNode: null,
          node
        });
      }
      this._tree._updateTabStop();
      this._tree._saveState();
    }
    _canSelect(node) {
      if (!this._options.selectable) {
        return false;
      }
      let onCanSelectNode = this._options.onCanSelectNode;
      return onCanSelectNode ? onCanSelectNode(node) : true;
    }
    _deselectNode(node) {
      this._removeFromSelection(node);
      this._tree._getNodeElementForNode(node)._deselect();
    }
  }

  /* The default icons are svg instead of text: the triangle characters come
   * from different fonts on each platform, so they differ in shape and size.
   * They are sized in em to follow the font size, and use currentColor to follow
   * --tree-element-toggler-color.
   */
  let triangle = points => `<svg width="0.8em" height="0.8em" viewBox="0 0 10 10" focusable="false"><polygon points="${points}" fill="currentColor"/></svg>`;
  let triangleDown = triangle("0.5,0.5 9.5,0.5 5,9.5");
  let triangleLeft = triangle("9.5,0.5 9.5,9.5 0.5,5");
  let triangleRight = triangle("0.5,0.5 0.5,9.5 9.5,5");
  let defaults = {
    animationSpeed: "fast",
    autoEscape: true,
    autoOpen: false,
    // true / false / int (open n levels starting at 0)
    buttonLeft: true,
    classPrefix: DEFAULT_CLASS_PREFIX,
    // the prefix of all css classes
    // closedIcon: undefined, // the default is a triangle; see getDefaultClosedIcon
    // commonClassName: undefined, // the class of every element; the default is "<classPrefix>-common"
    // data: undefined,
    // dataFilter: undefined,
    // dataUrl: undefined,
    dragAndDrop: false,
    keyboardSupport: true,
    multiSelect: false,
    nodeClass: Node,
    // onCanMove: undefined, // Can this node be moved?
    // onCanMoveTo: undefined, // Can this node be moved to this position? function(moved_node, target_node, position)
    // onCanSelectNode: undefined,
    // onCreateLi: undefined,
    // onDragMove: undefined,
    // onDragStop: undefined,
    // onGetStateFromStorage: undefined,
    // onIsMoveHandle: undefined,
    // onSetStateFromStorage: undefined,
    // openedIcon: undefined, // the default is a triangle pointing down
    openFolderDelay: 500,
    // The delay for opening a folder during drag and drop; the value is in milliseconds
    // rtl: undefined, // right-to-left support; true / false (default)
    saveState: false,
    // true / false / string (local storage key; the default key is "tree")
    selectable: true,
    showEmptyFolder: false,
    slide: true,
    // must display slide animation?
    startDndDelay: 300,
    // The delay for starting dnd (in milliseconds)
    tabIndex: 0,
    // treeClassName: undefined, // the class of the root element; the default is classPrefix
    useContextMenu: true
  };
  let setDefaultOptions = (htmlElement, inputOptions) => {
    let options = {
      ...defaults,
      ...inputOptions,
      animationSpeed: inputOptions.animationSpeed ?? getDefaultAnimationSpeed()
    };
    options.dataUrl ??= htmlElement.dataset.url;
    options.rtl ??= getRtlOptionFromHTMLElement(htmlElement);
    options.closedIcon ??= getDefaultClosedIcon(options);
    options.openedIcon ??= triangleDown;
    return options;
  };

  // No animation when the user asked the system for reduced motion
  let getDefaultAnimationSpeed = () => prefersReducedMotion() ? 0 : defaults.animationSpeed;
  let prefersReducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let getDefaultClosedIcon = options => {
    return options.rtl ? triangleLeft : triangleRight;
  };
  let getRtlOptionFromHTMLElement = htmlElement => {
    let dataRtl = htmlElement.dataset.rtl;
    if (dataRtl == "") {
      return true;
    }
    return dataRtl === "false" ? false : Boolean(dataRtl);
  };

  // Trigger a CustomEvent. Return if the event is processed (true) or cancelled (false).
  let triggerCustomEvent = (element, eventName, values) => {
    let event = new CustomEvent(eventName, {
      bubbles: true,
      cancelable: true,
      detail: values
    });
    element.dispatchEvent(event);
    return !event.defaultPrevented;
  };

  // Generated by config/generateVersion.mjs. Do not edit.
  let version$1 = "0.4.2";

  /*! Tree-element 0.4.2 | Copyright 2026 Marco Braak | Apache-2.0 | @license */

  // The types that appear in the public api. Consumers cannot import them from
  // the submodules directly, because those are not exposed in package.json.
  // Type only, so that the iife build keeps exposing the TreeElement class itself
  // as its global, instead of an object of named exports.

  class TreeElement {
    // With multiSelect: the node that is the tab stop, see updateTabStop

    /**
    @hidden
    */
    constructor({
      htmlElement,
      overrideTriggerEventProvider,
      ...options
    }) {
      this._htmlElement = htmlElement;
      this._options = setDefaultOptions(htmlElement, options);
      this._classNames = createClassNames(this._options);
      this._triggerEventProvider = overrideTriggerEventProvider ?? triggerCustomEvent;
      this._isInitialized = false;
      this._tree = new Node({}, true);
      this._nodeMap = new WeakMap();
      this._fallbackTabStop = null;
      this._activeNode = null;
      let {
        multiSelect
      } = this._options;
      let classNames = this._classNames;
      let treeElement = this._htmlElement;
      let selectNodeHandler = new SelectNodeHandler(this, this._options);
      let dataLoader = new DataLoader(this, treeElement, classNames, this._options);
      let saveStateHandler = new SaveStateHandler(this, selectNodeHandler, this._options);
      let scrollHandler = new ScrollHandler(treeElement, this._refreshHitAreas.bind(this));
      let dndHandler = new DragAndDropHandler(this, scrollHandler, treeElement, classNames, this._options);
      let keyHandler = new KeyHandler(this, selectNodeHandler, this._options);
      let renderer = new ElementsRenderer(this, treeElement, classNames, this._options);
      let mouseHandler = new MouseHandler(this, treeElement, classNames, this._options);
      this._dataLoader = dataLoader;
      this._dndHandler = dndHandler;
      this._keyHandler = keyHandler;
      this._mouseHandler = mouseHandler;
      this._renderer = renderer;
      this._saveStateHandler = saveStateHandler;
      this._scrollHandler = scrollHandler;
      this._selectNodeHandler = selectNodeHandler;
      if (multiSelect) {
        treeElement.addEventListener("focusin", this._handleFocusIn);
      }
      this._initData();
    }

    /**
     * Adds a sibling after a node.
     *
     * @returns The new node, or `null` when the node has no parent.
     * @group Changing the tree
     */
    addNodeAfter(nodeData, existingNode) {
      let newNode = existingNode.addAfter(nodeData);
      if (newNode) {
        this._refreshElements(existingNode.parent);
      }
      return newNode;
    }

    /**
     * Adds a sibling before a node.
     *
     * @returns The new node, or `null` when the node has no parent.
     * @group Changing the tree
     */
    addNodeBefore(nodeData, existingNode) {
      let newNode = existingNode.addBefore(nodeData);
      if (newNode) {
        this._refreshElements(existingNode.parent);
      }
      return newNode;
    }

    /**
     * Inserts a new node between a node and its parent. The siblings of the node
     * move along: the new node takes all children of the parent, and becomes its
     * only child.
     *
     * @returns The new node, or `null` when the node has no parent.
     * @group Changing the tree
     */
    addParentNode(nodeData, existingNode) {
      let newNode = existingNode.addParent(nodeData);
      if (newNode) {
        this._refreshElements(newNode.parent);
      }
      return newNode;
    }

    /**
     * Adds a node to the selection instead of replacing it.
     *
     * @param mustSetFocus - Move the focus to the node. Default `true`.
     * @group Selection
     */
    addToSelection(node, mustSetFocus = true) {
      this._selectNodeHandler._addToSelection(node);
      this._openParents(node);
      this._getNodeElementForNode(node)._select(mustSetFocus);
      this._updateTabStop();
      this._saveState();
    }

    /**
     * Adds a node as the last child of a parent.
     *
     * @example
     * ```js
     * tree.appendNode({ name: "child", id: 5 }, tree.getNodeById(1));
     * ```
     *
     * @returns The new node.
     * @group Changing the tree
     */
    appendNode(nodeData, parentNode) {
      let node = parentNode.append(nodeData);
      this._refreshElements(parentNode);
      return node;
    }

    /**
    A click on the title of a node selects it. With multiSelect it adds the
    node to the selection or removes it, and focuses it.
     @hidden
    */
    _clickTitle(node) {
      if (this._options.multiSelect) {
        this._selectNodeHandler._toggleNodeInSelection(node, false);
        this._focusNode(node);
      } else {
        this._selectNodeHandler._selectSingleNode(node);
      }
    }

    /**
     * Closes a folder. Await the promise when you need to know the closing
     * animation has finished.
     *
     * @example
     * ```js
     * await tree.closeNode(node);
     * console.log("closed");
     * ```
     *
     * @param slide - Override the `slide` option for this call.
     * @group Opening and closing
     */
    async closeNode(node, slide) {
      if (!(node.isFolder() || node.isEmptyFolder)) {
        return;
      }
      await this._createFolderElement(node)._close(slide ?? this._options.slide, this._options.animationSpeed);
      this._saveState();
    }

    /**
     * Empties the element and removes the tree's document-level keyboard
     * listener. Call it when you remove the tree from the page.
     *
     * @group Other
     */
    deinit() {
      this._htmlElement.textContent = "";
      this._dataLoader._deinit();
      this._keyHandler._deinit();
      this._mouseHandler._deinit();
      this._htmlElement.removeEventListener("focusin", this._handleFocusIn);
      this._tree = new Node({}, true);
    }

    /**
    Move the focus to a node, without selecting it.
     @hidden
    */
    _focusNode(node) {
      this._activeNode = node;
      this._updateTabStop();
      node.element?.focus();
    }

    /**
    With multiSelect: the active node, if it is still rendered in the tree.
     @hidden
    */
    _getActiveNode() {
      let element = this._activeNode?.element;
      return element && this._htmlElement.contains(element) ? this._activeNode : null;
    }

    /**
    The node of the HTML element that has the focus, if it is in this tree.
     @hidden
    */
    _getFocusedNode() {
      let activeElement = document.activeElement;

      // An active element must exist and the keyboard must still work for input elements.
      if (!activeElement || !["A", "LI", "SPAN"].includes(activeElement.tagName)) {
        return null;
      }
      let node = this.getNode(activeElement);
      return node?.tree === this._tree ? node : null;
    }

    /**
     * Returns the node that belongs to a `li` element the tree rendered.
     *
     * @group Finding nodes
     */
    getNode(element) {
      let liElement = element.closest(`li.${this._classNames._common}`);
      return liElement ? this._nodeMap.get(liElement) ?? null : null;
    }

    /**
     * Returns the first node for which the callback returns `true`.
     *
     * @example
     * ```js
     * const node = tree.getNodeByCallback((node) => node.children.length > 3);
     * ```
     *
     * @group Finding nodes
     */
    getNodeByCallback(callback) {
      return this._tree.getNodeByCallback(callback);
    }

    /**
     * Returns the node with this id.
     *
     * @example
     * ```js
     * const node = tree.getNodeById(1);
     * ```
     *
     * @group Finding nodes
     */
    getNodeById(id) {
      return this._tree.getNodeById(id);
    }

    /**
     * Returns the first node with this name.
     *
     * @group Finding nodes
     */
    getNodeByName(name) {
      return this._tree.getNodeByName(name);
    }

    /**
     * Like `getNodeByName`, but throws when there is no such node. Convenient
     * in tests and when a missing node is a bug.
     *
     * @group Finding nodes
     */
    getNodeByNameMustExist(name) {
      return this._tree.getNodeByNameMustExist(name);
    }

    /**
    @hidden
    */
    _getNodeElement(element) {
      let node = this.getNode(element);
      return node ? this._getNodeElementForNode(node) : null;
    }

    /**
    @hidden
    */
    _getNodeElementForNode(node) {
      return node.isFolder() ? this._createFolderElement(node) : this._createNodeElement(node);
    }

    /**
     * Returns all nodes with this property value.
     *
     * @example
     * ```js
     * tree.getNodesByProperty("color", "green");
     * ```
     *
     * @group Finding nodes
     */
    getNodesByProperty(key, value) {
      return this._tree.getNodesByProperty(key, value);
    }

    /**
     * Returns the selected node, or `null` when nothing is selected.
     *
     * @group Selection
     */
    getSelectedNode() {
      return this._selectNodeHandler._getSelectedNode();
    }

    /**
     * Returns the selected nodes.
     *
     * @group Selection
     */
    getSelectedNodes() {
      return this._selectNodeHandler._getSelectedNodes();
    }

    /**
     * Returns the current state—`open_nodes` and `selected_node`—whether or
     * not `saveState` is enabled.
     *
     * @group State
     */
    getState() {
      return this._saveStateHandler._getState();
    }

    /**
     * Returns the state as it is stored.
     *
     * @group State
     */
    getStateFromStorage() {
      return this._saveStateHandler._getStateFromStorage();
    }

    /**
     * Returns the root node. It is not rendered, and its `children` are the
     * top-level nodes.
     *
     * @group Finding nodes
     */
    getTree() {
      return this._tree;
    }

    /**
     * Returns the version of tree-element.
     *
     * @group Other
     */
    getVersion() {
      return version$1;
    }

    /**
     * Returns whether the user is dragging a node.
     *
     * @group Other
     */
    isDragging() {
      return this._dndHandler._isDragging;
    }

    /**
     * Returns whether the node is selected.
     *
     * @group Selection
     */
    isNodeSelected(node) {
      return this._selectNodeHandler._isNodeSelected(node);
    }

    /**
     * Loads data into the tree.
     *
     * @param parentNode - Replace this node's children instead of the whole
     * tree.
     * @group Loading data
     */
    loadData(data, parentNode) {
      if (data) {
        if (parentNode) {
          this._deselectNodes(parentNode);
          this._loadSubtree(data, parentNode);
        } else {
          this._initTree(data);
        }
        if (this.isDragging()) {
          this._dndHandler._refresh();
        }
      }
      this._triggerEvent("tree.set_data", {
        node: parentNode,
        treeData: data ?? undefined
      });
    }

    /**
     * Fetches data and loads it into the tree, or into `parentNode`.
     *
     * @param url - Defaults to the `dataUrl` option.
     * @group Loading data
     */
    async loadDataFromUrl(url, parentNode) {
      let requestUrl = url ? new RequestUrl(url) : this._createRequestUrl(parentNode);
      if (requestUrl) {
        await this._dataLoader._loadFromUrl(requestUrl, parentNode);
      }
    }

    /**
    @hidden
    */
    _mouseCapture(positionInfo) {
      return this._options.dragAndDrop ? this._dndHandler._mouseCapture(positionInfo) : false;
    }

    /**
    @hidden
    */
    _mouseDrag(positionInfo) {
      /* istanbul ignore if */
      if (!this._options.dragAndDrop) {
        return false;
      }
      let result = this._dndHandler._mouseDrag(positionInfo);
      this._scrollHandler._checkScrolling(positionInfo);
      return result;
    }

    /**
    @hidden
    */
    _mouseStart(positionInfo) {
      /* istanbul ignore if */
      if (!this._options.dragAndDrop) {
        return false;
      }
      return this._dndHandler._mouseStart(positionInfo);
    }

    /**
    @hidden
    */
    _mouseStop(positionInfo) {
      /* istanbul ignore if */
      if (!this._options.dragAndDrop) {
        return;
      }
      this._scrollHandler._stopScrolling();
      this._dndHandler._mouseStop(positionInfo);
    }

    /**
     * Selects the next visible node, like the down arrow key. With
     * `multiSelect` it moves the focus instead.
     *
     * @group Selection
     */
    moveDown() {
      this._keyHandler._moveDown();
    }

    /**
     * Moves a node inside the tree.
     *
     * @example
     * ```js
     * tree.moveNode(tree.getNodeById(2), tree.getNodeById(1), "inside");
     * ```
     *
     * @param position - `"before"`, `"after"` or `"inside"`.
     * @group Changing the tree
     */
    moveNode(node, targetNode, position) {
      this._tree.moveNode(node, targetNode, position);
      this._refreshElements(null);
    }

    /**
     * Selects the previous visible node, like the up arrow key. With
     * `multiSelect` it moves the focus instead.
     *
     * @group Selection
     */
    moveUp() {
      this._keyHandler._moveUp();
    }

    /**
     * Opens a folder, and the folders that contain it. A node marked `load_on_demand`
     * is fetched first, so await the promise when you need to know it is really
     * open.
     *
     * @example
     * ```js
     * await tree.openNode(node);
     * console.log("open");
     * ```
     *
     * @param slide - Override the `slide` option for this call.
     * @group Opening and closing
     */
    async openNode(node, slide = this._options.slide) {
      let doOpenNode = async (openedNode, slideOption) => {
        if (!openedNode.children.length) {
          return;
        }
        let folderElement = this._createFolderElement(openedNode);
        await folderElement._open(slideOption, this._options.animationSpeed);
      };
      if (node.isFolder() || node.isEmptyFolder) {
        if (node.load_on_demand) {
          await this._loadFolderOnDemand(node, slide);
        } else {
          let parent = node.parent;
          while (parent) {
            // nb: do not open root element
            if (parent.parent) {
              await doOpenNode(parent, false);
            }
            parent = parent.parent;
          }
          await doOpenNode(node, slide);
          this._saveState();
        }
      }
    }

    /**
    @hidden
    */
    _openParents(node) {
      let parent = node.parent;
      if (parent?.parent && !parent.is_open) {
        void this.openNode(parent, false);
      }
    }

    /**
     * Adds a node as the first child of a parent.
     *
     * @returns The new node.
     * @group Changing the tree
     */
    prependNode(nodeData, parentNode) {
      let node = parentNode.prepend(nodeData);
      this._refreshElements(parentNode);
      return node;
    }

    /**
     * Re-renders the whole tree. Needed after changing node data directly
     * instead of through these methods.
     *
     * @group Changing the tree
     */
    refresh() {
      this._refreshElements(null);
    }

    /*
    Redraw the tree or part of the tree.
      from_node: redraw this subtree
    */
    /**
    @hidden
    */
    _refreshElements(fromNode) {
      let focusedNode = this._getFocusedNode();

      // The renderer marks the selected nodes, so only the focus needs restoring
      this._renderer._render(fromNode);
      if (focusedNode) {
        this._restoreFocus(focusedNode);
      }
      this._updateTabStop();
      this._triggerEvent("tree.refresh");
    }

    /**
     * Removes a node from the selection.
     *
     * @group Selection
     */
    removeFromSelection(node) {
      this._selectNodeHandler._removeFromSelection(node);
      this._getNodeElementForNode(node)._deselect();
      this._updateTabStop();
      this._saveState();
    }

    /**
     * Removes a node and its children.
     *
     * @group Changing the tree
     */
    removeNode(node) {
      this._selectNodeHandler._removeFromSelection(node, true); // including children

      let parent = node.parent;
      node.remove();
      this._refreshElements(parent);
    }

    /**
     * Render the children of a folder that is opened. A selected node in a
     * closed folder is rendered when the folder is opened, which can be after
     * it was selected. It becomes the tab stop then, so the fallback tab stop
     * must go.
     *
     * @hidden
     */
    _renderChildren(folder) {
      let ul = this._renderer._renderChildren(folder);
      this._updateTabStop();
      return ul;
    }

    /**
    @hidden
    */
    _saveState() {
      this._saveStateHandler._saveState();
    }

    /**
     * Scrolls the node into view.
     *
     * @group Selection
     */
    scrollToNode(node) {
      if (!node.element) {
        return;
      }
      let top = getOffsetTop(node.element) - getOffsetTop(this._htmlElement);
      this._scrollHandler._scrollToY(top);
    }

    /**
     * Replaces the selection, and opens the parents of the node.
     *
     * @param node - `null` clears the selection.
     * @param options - `mustSetFocus`: move focus to the node, default `true`.
     * `mustToggle`: deselect the node if it is already selected, default
     * `false`.
     * @group Selection
     */
    selectNode(node, options) {
      if (!node) {
        // Called with empty node -> deselect all nodes
        this._deselectAllNodes();
        this._saveStateHandler._saveState();
        return;
      }

      // Unlike a click, selecting the selected node again keeps it selected
      this._selectNodeHandler._selectSingleNode(node, {
        mustToggle: false,
        ...options
      });
    }

    /**
    Set this HTML element to this node in the node map.
     @hidden
    */
    _setNodeElement(element, node) {
      this._nodeMap.set(element, node);
    }

    /**
     * Changes an option after construction. Only some options can be changed:
     * the others throw an error. See
     * [Options](/reference/options#changing-an-option-later).
     *
     * @group Other
     */
    setOption(option, value) {
      if (!changeableOptions.includes(option)) {
        throw new Error(`The option ${option} can only be set in the constructor`);
      }
      this._options[option] = value;
      switch (option) {
        case "dragAndDrop":
          {
            this._renderer._setDragAndDrop(Boolean(value));
            break;
          }
        case "keyboardSupport":
          {
            this._keyHandler._setKeyboardSupport(Boolean(value));
            break;
          }
        case "multiSelect":
          {
            this._setMultiSelect(Boolean(value));
            break;
          }
        case "tabIndex":
          {
            this._options.tabIndex = value ?? undefined;
            this._renderer._setTabIndex(this._options.tabIndex);
            this._fallbackTabStop = null;
            this._updateTabStop();
            break;
          }
        // No default
      }
    }

    /**
     * Applies a state to the tree, and saves it to storage when `saveState` is
     * enabled.
     *
     * @group State
     */
    setState(state) {
      this._saveStateHandler._setInitialState(state);
      this._refreshElements(null);
      this._saveState();
    }

    /**
     * Closes an open node and opens a closed one. Await the promise when you
     * need to know the node is really open or closed, like with `openNode` and
     * `closeNode`.
     *
     * @param slide - Override the `slide` option for this call.
     * @group Opening and closing
     */
    async toggle(node, slide = null) {
      let mustSlide = slide ?? this._options.slide;
      if (node.is_open) {
        await this.closeNode(node, mustSlide);
      } else {
        await this.openNode(node, mustSlide);
      }
    }

    /**
     * Returns the tree as a JSON string, including changes made through the
     * API.
     *
     * @group Other
     */
    toJson() {
      return JSON.stringify(this._tree.getData());
    }

    /**
    Triggers an event on the tree element. Returns false when it is cancelled.
     @hidden
    */
    _triggerEvent(eventName, values) {
      return this._triggerEventProvider(this._htmlElement, eventName, values);
    }

    /**
     * Updates the data of a node and re-renders it. A string updates just the
     * name.
     *
     * Changing the `id` re-indexes the node. `children` and `parent` are
     * ignored—use `loadData` or `moveNode` for those.
     *
     * @example
     * ```js
     * tree.updateNode(node, "new name");
     * tree.updateNode(node, { name: "new name", color: "red" });
     * ```
     *
     * @group Changing the tree
     */
    updateNode(node, data) {
      let idIsChanged = typeof data === "object" && data.id != null && data.id !== node.id;
      if (idIsChanged) {
        this._tree._removeNodeFromIndex(node);
      }
      node.setData(data);
      if (idIsChanged) {
        this._tree._addNodeToIndex(node);
      }
      if (typeof data === "object" && data.children && Array.isArray(data.children)) {
        node.removeChildren();
        if (data.children.length) {
          node.loadFromData(data.children);
        }
      }
      this._refreshElements(node);
    }

    /**
     * Keyboard users reach the tree through the tab stop. The selected node is
     * the tab stop, see NodeElement.select. Without a selected node, the first
     * node is the tab stop, so the tree can always be reached.
     * With multiSelect the tab stop is the active node: the node that was
     * focused last. Without one, it is the first node.
     *
     * @hidden
     */
    _updateTabStop() {
      let tabIndex = this._options.tabIndex;
      let multiSelect = this._options.multiSelect;
      let previousTabStop = this._fallbackTabStop;
      let tabStop;
      if (tabIndex == null) {
        tabStop = null;
      } else if (multiSelect) {
        tabStop = this._getActiveNode()?.element ?? this._getFirstTreeItem();
      } else {
        tabStop = this._hasRenderedSelectedNode() ? null : this._getFirstTreeItem();
      }
      if (previousTabStop && previousTabStop !== tabStop && (multiSelect || previousTabStop.getAttribute("aria-selected") !== "true")) {
        previousTabStop.setAttribute("tabindex", "-1");
      }
      if (tabStop && tabIndex != null) {
        tabStop.setAttribute("tabindex", String(tabIndex));
      }
      this._fallbackTabStop = tabStop;
    }

    // Open the nodes up to the autoOpen level. A folder that is loaded on
    // demand is fetched first, and its children are opened when the data has
    // arrived.
    async _autoOpenNodesOnDemand() {
      let maxLevel = this._getAutoOpenMaxLevel();
      let openNodes = async () => {
        let loading = [];
        this._tree.iterate((node, level) => {
          if (node.load_on_demand) {
            if (!node.is_loading) {
              loading.push(this.openNode(node, false).then(openNodes));
            }
            return false;
          }
          void this.openNode(node, false);
          return level !== maxLevel;
        });
        await Promise.all(loading);
      };
      await openNodes();
    }
    _createFolderElement(node) {
      return new FolderElement(node, this._htmlElement, this._classNames, this._scrollHandler, this._options, this, this._renderer._icons);
    }
    _createNodeElement(node) {
      return new NodeElement(node, this._htmlElement, this._classNames, this._scrollHandler, this._options);
    }

    /* Create a RequestUrl based on the url in the options.
     * Add a 'node' query parameter for loading on demand
     * Add a 'selected_node' query parameter if a node is selected.
     */
    _createRequestUrl(node) {
      let dataUrl = this._options.dataUrl;
      let url = typeof dataUrl === "function" ? dataUrl(node) : dataUrl;
      if (!url) {
        return null;
      }
      let requestUrl = new RequestUrl(url);

      // An id can be 0, so compare with null instead of testing for a truthy
      // value.
      if (node) {
        // Load on demand of a subtree; add node parameter
        if (node.id != null) {
          requestUrl._setSearchParam("node", node.id.toString());
        }
      } else {
        // Add selected_node parameter
        let selectedNodeId = this._getNodeIdToBeSelected();
        if (selectedNodeId != null) {
          requestUrl._setSearchParam("selected_node", selectedNodeId.toString());
        }
      }
      return requestUrl;
    }
    _deselectAllNodes() {
      for (let node of this.getSelectedNodes()) {
        this.removeFromSelection(node);
      }
    }

    // Deselect the children of the node.
    _deselectNodes(parentNode) {
      let selectedNodesUnderParent = this._selectNodeHandler._getSelectedNodesUnder(parentNode);
      for (let n of selectedNodesUnderParent) {
        this._selectNodeHandler._removeFromSelection(n);
      }
    }

    // Get the maximum level for auto open
    _getAutoOpenMaxLevel() {
      if (this._options.autoOpen === true) {
        return -1;
      }
      if (typeof this._options.autoOpen === "number") {
        return this._options.autoOpen;
      }
      if (typeof this._options.autoOpen === "string") {
        return parseInt(this._options.autoOpen, 10);
      }

      /* istanbul ignore next @preserve */
      return 0;
    }

    // The treeitem of the first node, or null when the tree is empty
    _getFirstTreeItem() {
      return this._tree.children[0]?.element ?? null;
    }
    _getNodeIdToBeSelected() {
      return this._saveStateHandler._getNodeIdToBeSelected();
    }

    // With multiSelect, the focused node becomes the tab stop
    _handleFocusIn = () => {
      let node = this._getFocusedNode();
      if (!node || node === this._activeNode) {
        return;
      }
      this._activeNode = node;
      this._updateTabStop();
    };
    _hasRenderedSelectedNode() {
      return this.getSelectedNodes().some(node => Boolean(node.element));
    }
    _initData() {
      if (this._options.data) {
        this.loadData(this._options.data);
      } else {
        let dataUrl = this._createRequestUrl();
        if (dataUrl) {
          void this.loadDataFromUrl();
        } else {
          this.loadData([]);
        }
      }
    }
    _initTree(data) {
      let doInit = () => {
        if (this._isInitialized) {
          return;
        }
        this._isInitialized = true;
        this._triggerEvent("tree.init");
      };

      // Before the tree is replaced: then the focused node is no longer in it
      let focusedNode = this._getFocusedNode();
      this._tree = new this._options.nodeClass(null, true, this._options.nodeClass);
      this._selectNodeHandler._clear();
      this._tree.loadFromData(data);
      let mustLoadOnDemand = this._setInitialState();
      this._refreshElements(null);
      if (focusedNode) {
        this._restoreFocus(focusedNode);
      }
      if (mustLoadOnDemand) {
        // Load data on demand and then init the tree
        void this._setInitialStateOnDemand().then(doInit);
      } else {
        doInit();
      }
    }
    async _loadFolderOnDemand(node, slide) {
      node.is_loading = true;
      await this.loadDataFromUrl(undefined, node);

      // Loading failed, or there is no url. Opening the node now would load it
      // again, without end. Leave it closed so the user can try again.
      if (node.load_on_demand) {
        node.is_loading = false;
        return;
      }
      await this.openNode(node, slide);
    }
    _loadSubtree(data, parentNode) {
      parentNode.loadFromData(data);
      parentNode.load_on_demand = false;
      parentNode.is_loading = false;
      this._refreshElements(parentNode);
    }

    // Rendering replaces the elements of the nodes, so a focused element can be
    // gone. Then move the focus to the new element of the same node. After
    // loadData the nodes are new objects, so look the node up by its id.
    _refreshHitAreas() {
      this._dndHandler._refresh();
    }
    _restoreFocus(focusedNode) {
      if (this._htmlElement.contains(document.activeElement)) {
        return;
      }
      let node = (focusedNode.id == null ? null : this.getNodeById(focusedNode.id)) ?? focusedNode;
      let element = node.element;
      if (element && this._htmlElement.contains(element)) {
        element.focus();
      }
    }

    // Set initial state, either by restoring the state or auto-opening nodes
    // result: must load nodes on demand?
    _setInitialState() {
      let restoreState = () => {
        // result: is state restored, must load on demand?
        let state = this._saveStateHandler._getStateFromStorage();
        if (state) {
          let mustLoadOnDemand = this._saveStateHandler._setInitialState(state);

          // return true: the state is restored
          return [true, mustLoadOnDemand];
        }
        return [false, false];
      };
      let autoOpenNodes = () => {
        // result: must load on demand?
        if (this._options.autoOpen === false) {
          return false;
        }
        let maxLevel = this._getAutoOpenMaxLevel();
        let mustLoadOnDemand = false;
        this._tree.iterate((node, level) => {
          if (node.load_on_demand) {
            mustLoadOnDemand = true;
            return false;
          }
          if (node.hasChildren()) {
            node.is_open = true;
            return level !== maxLevel;
          }
          return false;
        });
        return mustLoadOnDemand;
      };
      let [isRestored, mustLoadOnDemand] = restoreState(); // eslint-disable-line prefer-const

      if (!isRestored) {
        mustLoadOnDemand = autoOpenNodes();
      }
      return mustLoadOnDemand;
    }

    // Set the initial state for nodes that are loaded on demand
    async _setInitialStateOnDemand() {
      let state = this._saveStateHandler._getStateFromStorage();
      if (state) {
        await this._saveStateHandler._setInitialStateOnDemand(state);
      } else {
        await this._autoOpenNodesOnDemand();
      }
    }

    /* Change multiSelect after construction. The attributes of the nodes
     * depend on it, so the tree is rendered again. The selection is kept: a
     * tree without multiSelect can also have several selected nodes, see
     * addToSelection.
     */
    _setMultiSelect(multiSelect) {
      let focusedNode = this._getFocusedNode();
      this._renderer._setMultiSelect(multiSelect);
      if (multiSelect) {
        this._htmlElement.addEventListener("focusin", this._handleFocusIn);
      } else {
        this._htmlElement.removeEventListener("focusin", this._handleFocusIn);
      }
      this._activeNode = multiSelect ? focusedNode : null;
      this._fallbackTabStop = null;
      this._refreshElements(null);
    }
  }

  // Attributes of tree-element events that have a different name in the jqTree api.
  // Attributes that are not listed here are passed on unchanged; e.g. 'node' and
  // 'isLoading'.
  const attributeNames = {
    deselectedNode: "deselected_node",
    moveInfo: "move_info",
    originalEvent: "click_event",
    parentNode: "parent_node",
    treeData: "tree_data"
  };

  // Attributes of the move info of the tree.move event.
  const moveInfoAttributeNames = {
    doMove: "do_move",
    movedNode: "moved_node",
    originalEvent: "original_event",
    previousParent: "previous_parent",
    targetNode: "target_node"
  };
  const convertAttributes = (values, names) => Object.fromEntries(Object.entries(values).map(([key, value]) => [names[key] ?? key, value]));
  const convertValues = values => {
    const result = convertAttributes(values, attributeNames);
    if (result.move_info) {
      result.move_info = convertAttributes(result.move_info, moveInfoAttributeNames);
    }
    return result;
  };
  const triggerJQueryEvent = (element, eventName, inputValues) => {
    const values = inputValues ? convertValues(inputValues) : {};
    if (values.element) {
      values.$el = jQuery(values.element);
      delete values.element;
    }
    let event;
    switch (eventName) {
      case "tree.deselect":
        event = jQuery.Event("tree.select", {
          node: null,
          previous_node: values.node
        });
        break;
      case "tree.loaded_data":
        event = jQuery.Event("tree.loading_data", {
          ...values,
          isLoading: false,
          node: values.node ?? null
        });
        break;
      case "tree.loading_data":
        event = jQuery.Event("tree.loading_data", {
          ...values,
          isLoading: true,
          node: values.node ?? null
        });
        break;
      case "tree.set_data":
        values.parent_node = values.node;
        delete values.node;
        event = jQuery.Event("tree.load_data", values);
        break;
      default:
        event = jQuery.Event(eventName, values);
        break;
    }
    jQuery(element).trigger(event);
    return !event.isDefaultPrevented();
  };

  const version = "2.1.1";

  const NODE_PARAM_IS_EMPTY = "Node parameter is empty";
  const PARAM_IS_EMPTY = "Parameter is empty: ";
  class JqTreeWidget {
    _element;
    _inputOptions;
    _treeElement;
    constructor(el, options) {
      this._element = jQuery(el);
      this._inputOptions = options;
    }
    addNodeAfter(newNodeInfo, existingNode) {
      return this._treeElement.addNodeAfter(newNodeInfo, existingNode);
    }
    addNodeBefore(newNodeInfo, existingNode) {
      if (!existingNode) {
        throw Error(PARAM_IS_EMPTY + "existingNode");
      }
      return this._treeElement.addNodeBefore(newNodeInfo, existingNode);
    }
    addParentNode(newNodeInfo, existingNode) {
      if (!existingNode) {
        throw Error(PARAM_IS_EMPTY + "existingNode");
      }
      return this._treeElement.addParentNode(newNodeInfo, existingNode);
    }
    addToSelection(node, mustSetFocus) {
      if (!node) {
        throw Error(NODE_PARAM_IS_EMPTY);
      }
      this._treeElement.addToSelection(node, mustSetFocus);
      return this._element;
    }
    appendNode(newNodeInfo, parentNodeParam) {
      const parentNode = parentNodeParam ?? this._treeElement.getTree();
      return this._treeElement.appendNode(newNodeInfo, parentNode);
    }
    closeNode(node, slideParam) {
      if (!node) {
        throw Error(NODE_PARAM_IS_EMPTY);
      }
      void this._treeElement.closeNode(node, slideParam ?? undefined);
      return this._element;
    }
    deinit() {
      this._element.off();
      this._treeElement.deinit();
    }
    destroy() {
      this.deinit();
    }
    getNodeByCallback(callback) {
      return this._treeElement.getNodeByCallback(callback);
    }
    getNodeByHtmlElement(inputElement) {
      const element = inputElement instanceof HTMLElement ? inputElement : inputElement.get(0);
      if (!element) {
        return null;
      }
      return this._treeElement.getNode(element);
    }
    getNodeById(nodeId) {
      return this._treeElement.getNodeById(nodeId);
    }
    getNodeByName(name) {
      return this._treeElement.getNodeByName(name);
    }
    getNodeByNameMustExist(name) {
      return this._treeElement.getNodeByNameMustExist(name);
    }
    getNodesByProperty(key, value) {
      return this._treeElement.getNodesByProperty(key, value);
    }
    getSelectedNode() {
      return this._treeElement.getSelectedNode() ?? false;
    }
    getSelectedNodes() {
      return this._treeElement.getSelectedNodes();
    }
    getState() {
      return this._treeElement.getState();
    }
    getStateFromStorage() {
      return this._treeElement.getStateFromStorage();
    }
    getTree() {
      return this._treeElement.getTree();
    }
    getVersion() {
      return version;
    }
    init() {
      const htmlElement = this._element.get(0);
      this._element.on("tree.loading_data", this._handleLoadingDataEvent.bind(this));
      this._element.on("tree.load_failed", this._handleLoadFailedEvent.bind(this));
      const options = this._transformInputOptions();
      const treeElement = new TreeElement({
        ...options,
        classPrefix: "jqtree",
        commonClassName: "jqtree_common",
        htmlElement,
        overrideTriggerEventProvider: triggerJQueryEvent,
        treeClassName: "jqtree-tree"
      });
      this._treeElement = treeElement;
    }
    isDragging() {
      return this._treeElement.isDragging();
    }
    isNodeSelected(node) {
      if (!node) {
        throw Error(NODE_PARAM_IS_EMPTY);
      }
      return this._treeElement.isNodeSelected(node);
    }
    loadData(data, parentNode) {
      this._treeElement.loadData(data, parentNode);
      return this._element;
    }

    /*
    signatures:
    - loadDataFromUrl(url, parent_node=null, on_finished=null)
        loadDataFromUrl('/my_data');
        loadDataFromUrl('/my_data', node1);
        loadDataFromUrl('/my_data', node1, function() { console.log('finished'); });
        loadDataFromUrl('/my_data', null, function() { console.log('finished'); });
      - loadDataFromUrl(parent_node=null, on_finished=null)
        loadDataFromUrl();
        loadDataFromUrl(node1);
        loadDataFromUrl(null, function() { console.log('finished'); });
        loadDataFromUrl(node1, function() { console.log('finished'); });
    */
    loadDataFromUrl(param1, param2, param3) {
      let parentNode;
      let onFinishedLoading;
      let url;

      // first parameter is url
      if (typeof param1 === "string") {
        url = param1;
        parentNode = param2;
        onFinishedLoading = param3;
      } else {
        // first parameter is not url
        parentNode = param1;
        onFinishedLoading = param2;
      }
      this._treeElement.loadDataFromUrl(url, parentNode).then(() => {
        if (onFinishedLoading) {
          onFinishedLoading();
        }
      }).catch(error => {
        throw error;
      });
      return this._element;
    }
    moveDown() {
      this._treeElement.moveDown();
      return this._element;
    }
    moveNode(node, targetNode, position) {
      if (!node) {
        throw Error(NODE_PARAM_IS_EMPTY);
      }
      if (!targetNode) {
        throw Error(PARAM_IS_EMPTY + "targetNode");
      }
      if (!position) {
        throw Error(PARAM_IS_EMPTY + "position");
      }
      this._treeElement.moveNode(node, targetNode, position);
      return this._element;
    }
    moveUp() {
      this._treeElement.moveUp();
      return this._element;
    }
    openNode(node, param1, param2) {
      if (!node) {
        throw Error(NODE_PARAM_IS_EMPTY);
      }
      let onFinished = null;
      let slide;
      if (typeof param1 === "function") {
        onFinished = param1;
        slide = param2;
      } else {
        slide = param1;
      }
      void this._treeElement.openNode(node, slide).then(() => {
        if (onFinished) {
          onFinished(node);
        }
      });
      return this._element;
    }
    prependNode(newNodeInfo, parentNodeParam) {
      const parentNode = parentNodeParam ?? this._treeElement.getTree();
      return this._treeElement.prependNode(newNodeInfo, parentNode);
    }
    refresh() {
      this._treeElement.refresh();
      return this._element;
    }
    reload(onFinished) {
      this._treeElement.loadDataFromUrl(undefined, undefined).then(() => {
        if (onFinished) {
          onFinished();
        }
      }).catch(error => {
        throw error;
      });
      return this._element;
    }
    removeFromSelection(node) {
      if (!node) {
        throw Error(NODE_PARAM_IS_EMPTY);
      }
      this._treeElement.removeFromSelection(node);
      return this._element;
    }
    removeNode(node) {
      if (!node) {
        throw Error(NODE_PARAM_IS_EMPTY);
      }
      if (!node.parent) {
        throw Error("Node has no parent");
      }
      this._treeElement.removeNode(node);
      return this._element;
    }
    scrollToNode(node) {
      if (!node) {
        throw Error(NODE_PARAM_IS_EMPTY);
      }
      this._treeElement.scrollToNode(node);
      return this._element;
    }
    selectNode(node, optionsParam) {
      // jqTree toggles by default: selecting the selected node deselects it
      this._treeElement.selectNode(node, {
        mustToggle: true,
        ...optionsParam
      });
      return this._element;
    }
    setOption(option, value) {
      this._treeElement.setOption(option, value);
      return this._element;
    }
    setState(state) {
      if (state) {
        this._treeElement.setState(state);
      }
      return this._element;
    }
    toggle(node, slideParam = null) {
      if (!node) {
        throw Error(NODE_PARAM_IS_EMPTY);
      }
      void this._treeElement.toggle(node, slideParam);
      return this._element;
    }
    toJson() {
      return this._treeElement.toJson();
    }
    updateNode(node, data) {
      if (!node) {
        throw Error(NODE_PARAM_IS_EMPTY);
      }
      if (!data) {
        return this._element;
      }
      this._treeElement.updateNode(node, data);
      return this._element;
    }
    _handleLoadFailedEvent(e) {
      const jqTreeOnLoadFailed = this._inputOptions.onLoadFailed;
      if (jqTreeOnLoadFailed) {
        const {
          error,
          response
        } = e;
        jqTreeOnLoadFailed({
          error,
          response
        });
      }
    }
    _handleLoadingDataEvent(e) {
      const jqTreeOnLoading = this._inputOptions.onLoading;
      if (jqTreeOnLoading) {
        const {
          $el,
          isLoading,
          node
        } = e;
        jqTreeOnLoading(isLoading, node ?? undefined, $el);
      }
    }
    _transformInputOptions() {
      function convertToIconElement(jqtreeIconElement) {
        if (jqtreeIconElement instanceof jQuery) {
          return jqtreeIconElement.get(0);
        } else {
          return jqtreeIconElement;
        }
      }
      const closedIcon = convertToIconElement(this._inputOptions.closedIcon);
      const openedIcon = convertToIconElement(this._inputOptions.openedIcon);
      let onCreateLi = undefined;
      const jqTreeOnCreateLi = this._inputOptions.onCreateLi;
      if (jqTreeOnCreateLi) {
        onCreateLi = (node, el, isSelected) => {
          jqTreeOnCreateLi(node, jQuery(el), isSelected);
        };
      }
      let onIsMoveHandle = undefined;
      const jqTreeOnIsMoveHandle = this._inputOptions.onIsMoveHandle;
      if (jqTreeOnIsMoveHandle) {
        onIsMoveHandle = el => jqTreeOnIsMoveHandle(jQuery(el));
      }
      return {
        ...this._inputOptions,
        closedIcon,
        onCreateLi,
        onIsMoveHandle,
        openedIcon
      };
    }
  }
  const register = () => {
    const getWidgetData = (el, dataKey) => {
      const widget = jQuery.data(el, dataKey);
      if (widget && widget instanceof JqTreeWidget) {
        return widget;
      } else {
        return null;
      }
    };
    const createWidget = ($el, options) => {
      for (const el of $el.get()) {
        const existingWidget = getWidgetData(el, "jqtree");
        if (!existingWidget) {
          const widget = new JqTreeWidget(el, options ?? {});
          if (!jQuery.data(el, "jqtree")) {
            jQuery.data(el, "jqtree", widget);
          }

          // Call init after setting data, so we can call methods
          widget.init();
        }
      }
      return $el;
    };
    const destroyWidget = $el => {
      for (const el of $el.get()) {
        const widget = getWidgetData(el, "jqtree");
        if (widget) {
          widget.destroy();
        }
        jQuery.removeData(el, "jqtree");
      }
    };
    const callFunction = ($el, functionName, args) => {
      let result = null;
      for (const el of $el.get()) {
        const widget = jQuery.data(el, "jqtree");
        if (widget && widget instanceof JqTreeWidget) {
          const widgetFunction = widget[functionName];
          if (widgetFunction && typeof widgetFunction === "function") {
            result = widgetFunction.apply(widget, args);
          }
        }
      }
      return result;
    };

    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    jQuery.fn.tree = function (argument1, ...args) {
      if (!argument1) {
        return createWidget(this, null);
      } else if (typeof argument1 === "object") {
        const options = argument1;
        return createWidget(this, options);
      } else if (typeof argument1 === "string" && argument1[0] !== "_") {
        const functionName = argument1;
        if (argument1 === "destroy") {
          destroyWidget(this);
          return undefined;
        } else {
          return callFunction(this, functionName, args);
        }
      } else {
        return undefined;
      }
    };
  };
  register();

  exports.JqTreeWidget = JqTreeWidget;

  return exports;

})({});
//# sourceMappingURL=tree.jquery.debug.js.map
