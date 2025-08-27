import { Plugin } from "@html_editor/plugin";
import { withSequence } from "@html_editor/utils/resource";
import { _t } from "@web/core/l10n/translation";
import { clamp } from "@web/core/utils/numbers";
import {
    addBackgroundGrid,
    additionalRowLimit,
    checkIfImageColumn,
    cleanUpGrid,
    getGridItemProperties,
    getGridProperties,
    resizeGrid,
    setElementToMaxZindex,
    hasGridLayoutOption,
    defaultGridPadding,
    reloadLazyImages,
    convertImageColumn,
    rowSize,
} from "@html_builder/utils/grid_layout_utils";

const gridItemSelector = ".row.o_grid_mode > div.o_grid_item";

function isGridItem(el) {
    return el.matches(gridItemSelector);
}

export class GridLayoutPlugin extends Plugin {
    static id = "gridLayout";
    static dependencies = ["history", "selection", "responsiveLayout"];
    static shared = ["convertToNormalColumn", "toggleGridMode"];
    resources = {
        get_overlay_buttons: withSequence(0, {
            getButtons: this.getActiveOverlayButtons.bind(this),
        }),
        on_cloned_handlers: this.onCloned.bind(this),
        on_removed_handlers: this.onRemoved.bind(this),
        // Drag and drop from sidebar
        on_snippet_preview_handlers: this.onSnippetPreviewOrDropped.bind(this),
        on_snippet_dropped_handlers: this.onSnippetPreviewOrDropped.bind(this),
        // Drag and drop from the page
        is_draggable_handlers: this.isDraggable.bind(this),
        on_element_dragged_handlers: this.onElementDragged.bind(this),
        on_element_over_dropzone_handlers: this.onDropzoneOver.bind(this),
        on_element_move_handlers: this.onDragMove.bind(this),
        on_element_out_dropzone_handlers: this.onDropzoneOut.bind(this),
        on_element_dropped_over_handlers: this.onElementDroppedOver.bind(this),
        on_element_dropped_near_handlers: this.onElementDroppedNear.bind(this),
        on_element_dropped_handlers: this.onElementDropped.bind(this),
    };

    setup() {
        this.overlayTarget = null;
    }

    getActiveOverlayButtons(target) {
        if (!isGridItem(target)) {
            this.overlayTarget = null;
            return [];
        }

        const buttons = [];
        this.overlayTarget = target;
        if (!this.dependencies.responsiveLayout.isMobileView(this.overlayTarget)) {
            buttons.push(
                {
                    class: "o_send_back oi",
                    title: _t("Send to back"),
                    handler: this.sendGridItemToBack.bind(this),
                },
                {
                    class: "o_bring_front oi",
                    title: _t("Bring to front"),
                    handler: this.bringGridItemToFront.bind(this),
                }
            );
        }
        return buttons;
    }

    onCloned({ cloneEl }) {
        if (isGridItem(cloneEl)) {
            // If it is a grid item, shift the clone by one cell to the right
            // and to the bottom, wrap to the first column if we reached the
            // last one.
            let { rowStart, rowEnd, columnStart, columnEnd } = getGridItemProperties(cloneEl);
            const columnSpan = columnEnd - columnStart;
            columnStart = columnEnd === 13 ? 1 : columnStart + 1;
            columnEnd = columnStart + columnSpan;
            const newGridArea = `${rowStart + 1} / ${columnStart} / ${rowEnd + 1} / ${columnEnd}`;
            cloneEl.style.gridArea = newGridArea;

            // Update the z-index and the grid row count.
            const rowEl = cloneEl.parentElement;
            setElementToMaxZindex(cloneEl, rowEl);
            resizeGrid(rowEl);
        }
    }

    onRemoved({ nextTargetEl }) {
        // Resize the grid, if any, to have the correct row count.
        // If the active element after a removal is a grid item, it means we
        // potentially removed a sibling grid item.
        if (nextTargetEl.classList.contains("o_grid_item")) {
            resizeGrid(nextTargetEl.parentElement);
        }
    }

    /**
     * Called when previewing/dropping a snippet.
     *
     * @param {Object} - snippetEl: the snippet
     */
    onSnippetPreviewOrDropped({ snippetEl }) {
        // Adjust the closest grid item if any.
        this.adjustGridItem(snippetEl);
    }

    /**
     * Adapts the height of a grid item (if any) to its content when a new
     * element goes in it and returns a function restoring the grid item height.
     *
     * @param {HTMLElement} el the new content
     * @returns {Function} a function restoring the grid item state
     */
    adjustGridItem(el) {
        const gridItemEl = el.closest(".o_grid_item");
        if (
            gridItemEl &&
            gridItemEl !== el &&
            !this.dependencies.responsiveLayout.isMobileView(gridItemEl)
        ) {
            const rowEl = gridItemEl.parentElement;
            const { rowGap, rowSize } = getGridProperties(rowEl);
            const { rowStart, rowEnd } = getGridItemProperties(gridItemEl);
            const oldRowSpan = rowEnd - rowStart;

            // Compute the new height.
            const { borderTop, borderBottom, paddingTop, paddingBottom } =
                window.getComputedStyle(gridItemEl);
            const borderY = parseFloat(borderTop) + parseFloat(borderBottom);
            const paddingY = parseFloat(paddingTop) + parseFloat(paddingBottom);
            const height = gridItemEl.scrollHeight + borderY + paddingY;

            const rowSpan = Math.ceil((height + rowGap) / (rowSize + rowGap));
            gridItemEl.style.gridRowEnd = rowStart + rowSpan;
            gridItemEl.classList.remove(`g-height-${oldRowSpan}`);
            gridItemEl.classList.add(`g-height-${rowSpan}`);
            resizeGrid(rowEl);

            return () => {
                // Restore the grid item height.
                gridItemEl.style.gridRowEnd = rowEnd;
                gridItemEl.classList.remove(`g-height-${rowSpan}`);
                gridItemEl.classList.add(`g-height-${oldRowSpan}`);
                resizeGrid(rowEl);
            };
        }

        return () => {};
    }

    /**
     * Computes the column and row spans of the column thanks to its width and
     * height and returns them. Also adds the grid classes to the column.
     *
     * @private
     * @param {HTMLElement} rowEl
     * @param {HTMLElement} columnEl
     * @param {Number} columnWidth the width in pixels of the column
     * @param {Number} columnHeight the height in pixels of the column
     * @returns {Object}
     */
    convertColumnToGrid(rowEl, columnEl, columnWidth, columnHeight) {
        const infix = this.config.mobileBreakpoint;
        // First, checking if the column only contains an image and if it is the
        // case, converting it.
        if (checkIfImageColumn(columnEl)) {
            convertImageColumn(columnEl);
        }

        // Taking the grid padding into account.
        const paddingX =
            parseFloat(rowEl.style.getPropertyValue("--grid-item-padding-x")) || defaultGridPadding;
        const paddingY =
            parseFloat(rowEl.style.getPropertyValue("--grid-item-padding-y")) || defaultGridPadding;
        columnWidth += 2 * paddingX;
        columnHeight += 2 * paddingY;

        // Computing the column and row spans.
        const { rowGap, rowSize, columnGap, columnSize } = getGridProperties(rowEl);
        const columnSpan = Math.round((columnWidth + columnGap) / (columnSize + columnGap));
        const rowSpan = Math.ceil((columnHeight + rowGap) / (rowSize + rowGap));

        // Removing the padding and offset classes.
        const regex = /^(pt|pb|col-|offset-)/;
        const toRemove = [...columnEl.classList].filter((c) => regex.test(c));
        columnEl.classList.remove(...toRemove);

        // Adding the grid classes.
        columnEl.classList.add(
            `g-col-${infix}-${columnSpan}`,
            `g-height-${rowSpan}`,
            `col-${infix}-${columnSpan}`
        );
        columnEl.classList.add("o_grid_item");

        return { columnSpan, rowSpan };
    }

    /**
     * Removes the grid properties from the grid column when it becomes a normal
     * column.
     *
     * @param {Element} columnEl
     */
    convertToNormalColumn(columnEl) {
        const infix = this.config.mobileBreakpoint;
        const gridSizeClasses = columnEl.className.match(
            new RegExp(`(g-col-${infix}|g-height)-[0-9]+`, "g")
        );
        columnEl.classList.remove(
            "o_grid_item",
            "o_grid_item_image",
            "o_grid_item_image_contain",
            ...gridSizeClasses
        );
        columnEl.style.removeProperty("z-index");
        columnEl.style.removeProperty("--grid-item-padding-x");
        columnEl.style.removeProperty("--grid-item-padding-y");
        columnEl.style.removeProperty("grid-area");
    }

    /**
     * Places each column in the grid based on their position and returns the
     * lowest row end.
     *
     * @private
     * @param {HTMLCollection} columnEls
     *      The children of the row element we are toggling in grid mode.
     * @param {Number} rowSize
     * @param {Number} rowGap
     * @param {Number} columnSize
     * @param {Number} columnGap
     * @returns {Number}
     */
    placeColumns(columnEls, rowSize, rowGap, columnSize, columnGap) {
        const infix = this.config.mobileBreakpoint;
        let maxRowEnd = 0;
        const columnSpans = [];
        let zIndex = 1;
        const imageColumns = []; // array of boolean telling if it is a column with only an image.

        for (const columnEl of columnEls) {
            // Finding out if the images are alone in their column.
            const isImageColumn = checkIfImageColumn(columnEl);
            const imageEl = columnEl.querySelector("img");
            // Checking if the column has a background color to take that into
            // account when computing its size and padding (to make it look good).
            const hasBackgroundColor = columnEl.classList.contains("o_cc");
            const isImageWithoutPadding = isImageColumn && !hasBackgroundColor;

            // Placing the column.
            const style = window.getComputedStyle(columnEl);
            // Horizontal placement.
            const borderLeft = parseFloat(style.borderLeft);
            const columnLeft =
                isImageWithoutPadding && !borderLeft ? imageEl.offsetLeft : columnEl.offsetLeft;
            // Getting the width of the column.
            const paddingLeft = parseFloat(style.paddingLeft);
            let width = isImageWithoutPadding
                ? parseFloat(imageEl.scrollWidth)
                : parseFloat(columnEl.scrollWidth) - (hasBackgroundColor ? 0 : 2 * paddingLeft);
            const borderX = borderLeft + parseFloat(style.borderRight);
            width += borderX + (hasBackgroundColor || isImageColumn ? 0 : 2 * defaultGridPadding);
            let columnSpan = Math.round((width + columnGap) / (columnSize + columnGap));
            if (columnSpan < 1) {
                columnSpan = 1;
            }
            const columnStart = Math.round(columnLeft / (columnSize + columnGap)) + 1;
            const columnEnd = columnStart + columnSpan;

            // Vertical placement.
            const borderTop = parseFloat(style.borderTop);
            const columnTop =
                isImageWithoutPadding && !borderTop ? imageEl.offsetTop : columnEl.offsetTop;
            // Getting the top and bottom paddings and computing the row offset.
            const paddingTop = parseFloat(style.paddingTop);
            const paddingBottom = parseFloat(style.paddingBottom);
            const rowOffsetTop = Math.floor((paddingTop + rowGap) / (rowSize + rowGap));
            // Getting the height of the column.
            let height = isImageWithoutPadding
                ? parseFloat(imageEl.scrollHeight)
                : parseFloat(columnEl.scrollHeight) -
                  (hasBackgroundColor ? 0 : paddingTop + paddingBottom);
            const borderY = borderTop + parseFloat(style.borderBottom);
            height += borderY + (hasBackgroundColor || isImageColumn ? 0 : 2 * defaultGridPadding);
            const rowSpan = Math.ceil((height + rowGap) / (rowSize + rowGap));
            const rowStart =
                Math.round(columnTop / (rowSize + rowGap)) +
                1 +
                (hasBackgroundColor || isImageWithoutPadding ? 0 : rowOffsetTop);
            const rowEnd = rowStart + rowSpan;

            columnEl.style.gridArea = `${rowStart} / ${columnStart} / ${rowEnd} / ${columnEnd}`;
            columnEl.classList.add("o_grid_item");

            // Adding the grid classes.
            columnEl.classList.add(`g-col-${infix}-${columnSpan}`, `g-height-${rowSpan}`);
            // Setting the initial z-index.
            columnEl.style.zIndex = zIndex++;
            // Setting the paddings.
            if (hasBackgroundColor) {
                columnEl.style.setProperty("--grid-item-padding-y", `${paddingTop}px`);
                columnEl.style.setProperty("--grid-item-padding-x", `${paddingLeft}px`);
            }
            // Reload the images.
            reloadLazyImages(columnEl);

            maxRowEnd = Math.max(rowEnd, maxRowEnd);
            columnSpans.push(columnSpan);
            imageColumns.push(isImageColumn);
        }

        for (const [i, columnEl] of [...columnEls].entries()) {
            // Removing padding and offset classes.
            const regex = new RegExp(`^(((pt|pb)\\d{1,3}$)|col-${infix}-|offset-${infix}-)`);
            const toRemove = [...columnEl.classList].filter((c) => regex.test(c));
            columnEl.classList.remove(...toRemove);
            columnEl.classList.add(`col-${infix}-` + columnSpans[i]);

            // If the column only has an image, convert it.
            if (imageColumns[i]) {
                convertImageColumn(columnEl);
            }
        }

        return maxRowEnd;
    }

    /**
     * Puts the grid item behind all the others (minimum z-index).
     */
    sendGridItemToBack() {
        const rowEl = this.overlayTarget.parentNode;
        const columnEls = [...rowEl.children].filter((el) => el !== this.overlayTarget);
        const minZindex = Math.min(...columnEls.map((el) => el.style.zIndex));

        // While the minimum z-index is not 0, it is OK to decrease it and to
        // set the column to it. Otherwise, the column is set to 0 and the
        // other columns z-index are increased by one.
        if (minZindex > 0) {
            this.overlayTarget.style.zIndex = minZindex - 1;
        } else {
            columnEls.forEach((columnEl) => columnEl.style.zIndex++);
            this.overlayTarget.style.zIndex = 0;
        }
    }

    /**
     * Toggles the row (= child element of containerEl) in grid mode.
     *
     * @private
     * @param {Element} containerEl element with the class "container"
     * @param {Function} preserveSelection called to preserve the text selection
     *   when needed
     */
    toggleGridMode(containerEl, preserveSelection) {
        const infix = this.config.mobileBreakpoint;
        let rowEl = containerEl.querySelector(":scope > .row");
        const outOfRowEls = [...containerEl.children].filter((el) => !el.classList.contains("row"));

        // Keep the text selection.
        const restoreSelection =
            !rowEl || outOfRowEls.length > 0 ? preserveSelection().restore : () => {};

        // For the snippets having elements outside of the row (and therefore not in
        // a column), create a column and put these elements in it so they can also
        // be placed in the grid.
        if (rowEl && outOfRowEls.length > 0) {
            const columnEl = document.createElement("div");
            columnEl.classList.add(`col-${infix}-12`);
            for (let i = outOfRowEls.length - 1; i >= 0; i--) {
                columnEl.prepend(outOfRowEls[i]);
            }
            rowEl.prepend(columnEl);
        }

        // If the number of columns is "None", create a column with the content.
        if (!rowEl) {
            rowEl = document.createElement("div");
            rowEl.classList.add("row");

            const columnEl = document.createElement("div");
            columnEl.classList.add(`col-${infix}-12`);

            const containerChildren = containerEl.children;
            // Looping backwards because elements are removed, so the indexes are
            // not lost.
            for (let i = containerChildren.length - 1; i >= 0; i--) {
                columnEl.prepend(containerChildren[i]);
            }
            rowEl.appendChild(columnEl);
            containerEl.appendChild(rowEl);
        }
        restoreSelection();

        // Converting the columns to grid and getting back the number of rows.
        const columnEls = rowEl.children;
        const columnSize = rowEl.clientWidth / 12;
        rowEl.style.position = "relative";
        const rowCount = this.placeColumns(columnEls, rowSize, 0, columnSize, 0) - 1;
        rowEl.style.removeProperty("position");
        rowEl.dataset.rowCount = rowCount;

        // Removing the classes that break the grid.
        const classesToRemove = [...rowEl.classList].filter((c) => /^align-items/.test(c));
        rowEl.classList.remove(...classesToRemove);

        rowEl.classList.add("o_grid_mode");
    }

    /**
     * Puts the grid item in front all the others (maximum z-index).
     */
    bringGridItemToFront() {
        const rowEl = this.overlayTarget.parentNode;
        setElementToMaxZindex(this.overlayTarget, rowEl);
    }

    //--------------------------------------------------------------------------
    // DRAG AND DROP HANDLERS (from the page)
    //--------------------------------------------------------------------------

    /**
     * Tells if the given element is draggable.
     *
     * @param {HTMLElement} targetEl the element
     * @returns {Boolean}
     */
    isDraggable(targetEl) {
        // The columns move handles are not visible in mobile view to prevent
        // dragging them.
        const isColumn = targetEl.parentElement?.classList.contains("row");
        if (isColumn && this.dependencies.responsiveLayout.isMobileView(targetEl)) {
            return false;
        }
        return true;
    }

    /**
     * Called when we start dragging an element.
     *
     * @param {Object} - draggedEl: the dragged element
     *                 - dragState: the current drag state
     */
    onElementDragged({ draggedEl, dragState }) {
        const parentEl = draggedEl.parentElement;
        const isColumn = parentEl.classList.contains("row");
        if (isColumn) {
            const rowEl = parentEl;
            const containerEl = rowEl.parentElement;
            const columnEl = draggedEl;

            // Allow the grid mode if the container has the option or if
            // the grid mode is already activated.
            const hasGridOption = hasGridLayoutOption(containerEl);
            const isRowInGridMode = rowEl.classList.contains("o_grid_mode");
            const allowGridMode = hasGridOption || isRowInGridMode;

            if (allowGridMode) {
                // Toggle the grid mode if it is not already on.
                if (!isRowInGridMode) {
                    const preserveSelection = this.dependencies.selection.preserveSelection;
                    this.toggleGridMode(containerEl, preserveSelection);
                }
                const gridItemProps = getGridItemProperties(columnEl);

                // Store the grid column and row spans of the column.
                const { columnStart, columnEnd, rowStart, rowEnd } = gridItemProps;
                dragState.columnSpan = columnEnd - columnStart;
                dragState.rowSpan = rowEnd - rowStart;

                // Store the initial state of the column.
                const { gridArea, zIndex } = gridItemProps;
                dragState.startGridArea = gridArea;
                dragState.startZindex = zIndex;
                dragState.startGridEl = rowEl;
            } else {
                // If the column comes from a snippet that does not toggle the
                // grid mode on drag, store its width and height to use them
                // when the column goes over a grid dropzone.
                const style = window.getComputedStyle(columnEl);
                const { borderLeft, borderRight, borderTop, borderBottom } = style;
                const borderX = parseFloat(borderLeft) + parseFloat(borderRight);
                const borderY = parseFloat(borderTop) + parseFloat(borderBottom);
                // Use the image dimension if the column only contains an image.
                const isImageColumn = checkIfImageColumn(columnEl);
                const sizedEl = isImageColumn ? columnEl.querySelector("img") : columnEl;
                dragState.columnWidth = sizedEl.scrollWidth + borderX;
                dragState.columnHeight = sizedEl.scrollHeight + borderY;
            }
        }
    }

    /**
     * Called when the element is dragged over a dropzone.
     *
     * @param {Object}
     */
    onDropzoneOver({ draggedEl, dragState }) {
        const dropzoneEl = dragState.currentDropzoneEl;
        if (!dropzoneEl.classList.contains("oe_grid_zone")) {
            // Adjust the closest grid item if any.
            dragState.restoreGridItem = this.adjustGridItem(draggedEl);
            return;
        }

        const rowEl = dropzoneEl.parentElement;
        const columnEl = draggedEl;
        // If the column does not come from a grid mode snippet, convert it to a
        // grid item and store its dimensions.
        if (!columnEl.classList.contains("o_grid_item")) {
            const { columnWidth, columnHeight } = dragState;
            const spans = this.convertColumnToGrid(rowEl, columnEl, columnWidth, columnHeight);
            dragState.columnSpan = spans.columnSpan;
            dragState.rowSpan = spans.rowSpan;
        }
        const { columnSpan, rowSpan } = dragState;

        // Create the drag helper.
        const dragHelperEl = document.createElement("div");
        dragHelperEl.classList.add("o_we_drag_helper");
        dragHelperEl.style.gridArea = `1 / 1 / ${1 + rowSpan} / ${1 + columnSpan}`;
        rowEl.append(dragHelperEl);

        // Add the background grid and update the dropzone (in the case where
        // the column is bigger than the grid).
        const backgroundGridEl = addBackgroundGrid(rowEl, rowSpan);
        const rowCount = Math.max(rowEl.dataset.rowCount, rowSpan);
        dropzoneEl.style.gridRowEnd = rowCount + 1;

        // Set the column, the background grid and the drag helper z-indexes.
        // The grid item z-index is set to its original one if we are in its
        // starting grid, or to the maximum z-index of the grid otherwise.
        const { startGridEl, startZindex } = dragState;
        if (rowEl === startGridEl) {
            columnEl.style.zIndex = startZindex;
        } else {
            setElementToMaxZindex(columnEl, rowEl);
        }
        setElementToMaxZindex(backgroundGridEl, rowEl);
        setElementToMaxZindex(dragHelperEl, rowEl);

        // Force the column height and width to keep its size when the grid-area
        // will be removed (as it prevents it from moving with the mouse).
        const { rowGap, rowSize, columnGap, columnSize } = getGridProperties(rowEl);
        const columnHeight = rowSpan * (rowSize + rowGap) - rowGap;
        const columnWidth = columnSpan * (columnSize + columnGap) - columnGap;
        Object.assign(columnEl.style, {
            height: `${columnHeight}px`,
            width: `${columnWidth}px`,
            position: "absolute",
            gridArea: "",
        });
        rowEl.style.position = "relative";

        // Store information needed to drag over the grid.
        Object.assign(dragState, {
            startHeight: rowEl.clientHeight,
            currentHeight: rowEl.clientHeight,
            dragHelperEl,
            backgroundGridEl,
            overGrid: true,
        });
    }

    /**
     * Called when the element is dragged out of a dropzone.
     *
     * @param {Object}
     */
    onDropzoneOut({ draggedEl, dragState }) {
        const dropzoneEl = dragState.currentDropzoneEl;
        if (!dropzoneEl.classList.contains("oe_grid_zone")) {
            // Restore the adjusted grid item (if any).
            if ("restoreGridItem" in dragState) {
                dragState.restoreGridItem();
                delete dragState.restoreGridItem;
            }
            return;
        }

        dragState.overGrid = false;
        // Clean the grid and the column.
        const columnEl = draggedEl;
        const rowEl = dropzoneEl.parentElement;
        const { dragHelperEl, backgroundGridEl } = dragState;
        cleanUpGrid(rowEl, columnEl, dragHelperEl, backgroundGridEl);
        columnEl.style.removeProperty("z-index");

        // Resize the grid and the dropzone.
        resizeGrid(rowEl);
        const rowCount = parseInt(rowEl.dataset.rowCount);
        dropzoneEl.style.gridRowEnd = Math.max(rowCount + 1, 1);
    }

    /**
     * Called when the element is dropped when over a dropzone.
     *
     * @param {Object} - droppedEl: the dropped element
     *                 - dragState: the current drag state
     */
    onElementDroppedOver({ droppedEl, dragState }) {
        const dropzoneEl = dragState.currentDropzoneEl;
        const columnEl = droppedEl;
        if (dropzoneEl.classList.contains("oe_grid_zone")) {
            dragState.overGrid = false;
            const rowEl = dropzoneEl.parentElement;
            const { dragHelperEl, backgroundGridEl } = dragState;

            // Place the column at the same grid-area as the drag helper.
            columnEl.style.gridArea = dragHelperEl.style.gridArea;

            // Clean the grid and the column and resize the grid.
            cleanUpGrid(rowEl, columnEl, dragHelperEl, backgroundGridEl);
            resizeGrid(rowEl);
        } else if (columnEl.classList.contains("o_grid_item")) {
            // Case when dropping a grid item in a non-grid dropzone.
            this.convertToNormalColumn(columnEl);
        }
    }

    /**
     * Called when the element is dropped near a dropzone.
     *
     * @param {Object} - droppedEl: the dropped element
     *                 - dropzoneEl: the closest dropzone
     *                 - dragState: the current drag state
     */
    onElementDroppedNear({ droppedEl, dropzoneEl, dragState }) {
        const columnEl = droppedEl;
        if (dropzoneEl.classList.contains("oe_grid_zone")) {
            const rowEl = dropzoneEl.parentElement;
            // If the column does not come from a grid mode snippet, convert it to a
            // grid item and store its dimensions.
            if (!columnEl.classList.contains("o_grid_item")) {
                const { columnWidth, columnHeight } = dragState;
                const spans = this.convertColumnToGrid(rowEl, columnEl, columnWidth, columnHeight);
                dragState.columnSpan = spans.columnSpan;
                dragState.rowSpan = spans.rowSpan;
            }
            const { columnSpan, rowSpan } = dragState;

            // Place the column in the top left corner, set its z-index and
            // resize the grid.
            columnEl.style.gridArea = `1 / 1 / ${1 + rowSpan} / ${1 + columnSpan}`;
            const { startGridEl, startZindex } = dragState;
            if (rowEl === startGridEl) {
                columnEl.style.zIndex = startZindex;
            } else {
                setElementToMaxZindex(columnEl, rowEl);
            }
            resizeGrid(rowEl);
        } else if (columnEl.classList.contains("o_grid_item")) {
            // Case when a grid item is dropped near a non-grid dropzone.
            this.convertToNormalColumn(columnEl);
        }
    }

    /**
     * Called while moving the dragged element over a dropzone.
     *
     * @param {Object} - droppedEl: the dropped element
     *                 - dragState: the current drag state.
     *                 - x, y: the horizontal/vertical position of the helper
     */
    onDragMove({ draggedEl, dragState, x, y }) {
        if (!dragState.overGrid) {
            return;
        }

        // Get the column dimensions and the grid position.
        const columnEl = draggedEl;
        const columnHeight = parseFloat(columnEl.style.height);
        const columnWidth = parseFloat(columnEl.style.width);

        const rowEl = columnEl.parentElement;
        const rowRect = rowEl.getBoundingClientRect();
        const rowTop = rowRect.top;
        const rowLeft = rowRect.left;

        // Place the column where the mouse is, without overflowing horizontally
        // or above the top of the grid.
        const { mousePositionYOnElement, mousePositionXOnElement } = dragState;
        let top = y - rowTop - mousePositionYOnElement;
        let left = x - rowLeft - mousePositionXOnElement;
        top = top < 0 ? 0 : top;
        left = clamp(left, 0, rowEl.clientWidth - columnWidth);
        const bottom = top + columnHeight;
        columnEl.style.top = `${top}px`;
        columnEl.style.left = `${left}px`;

        // Compute the drag helper grid-area corresponding to the column
        // position.
        const { rowGap, rowSize, columnGap, columnSize } = getGridProperties(rowEl);
        const { columnSpan, rowSpan, dragHelperEl } = dragState;

        const rowStart = Math.round(top / (rowSize + rowGap)) + 1;
        const columnStart = Math.round(left / (columnSize + columnGap)) + 1;
        const rowEnd = rowStart + rowSpan;
        const columnEnd = columnStart + columnSpan;
        dragHelperEl.style.gridArea = `${rowStart} / ${columnStart} / ${rowEnd} / ${columnEnd}`;

        // Update the reference heights, the dropzone and the background grid,
        // depending on the vertical overflow/underflow.
        const dropzoneEl = dragState.currentDropzoneEl;
        const { startHeight, currentHeight, backgroundGridEl } = dragState;

        const rowOverflow = Math.round((bottom - currentHeight) / (rowSize + rowGap));
        const shouldUpdateRows =
            bottom > currentHeight || (bottom <= currentHeight && bottom > startHeight);
        const rowCount = Math.max(rowEl.dataset.rowCount, rowSpan);
        const maxRowEnd = rowCount + additionalRowLimit + 1;
        if (Math.abs(rowOverflow) >= 1 && shouldUpdateRows) {
            if (rowEnd <= maxRowEnd) {
                const newGridEnd = parseInt(dropzoneEl.style.gridRowEnd) + rowOverflow;
                dropzoneEl.style.gridRowEnd = newGridEnd;
                backgroundGridEl.style.gridRowEnd = newGridEnd;
                dragState.currentHeight += rowOverflow * (rowSize + rowGap);
            } else {
                // Do not add new rows if we have reached the limit.
                dropzoneEl.style.gridRowEnd = maxRowEnd;
                backgroundGridEl.style.gridRowEnd = maxRowEnd;
                dragState.currentHeight = (maxRowEnd - 1) * (rowSize + rowGap) - rowGap;
            }
        }
    }

    /**
     * Called when the element is dropped in general.
     *
     * @param {Object}
     */
    onElementDropped({ droppedEl, dragState }) {
        // Resize the grid from where the column came from (if any), as it may
        // have not been resized if the column did not go over it.
        const { startGridEl } = dragState;
        if (startGridEl) {
            resizeGrid(startGridEl);
        }

        // Adjust the closest grid item if any.
        if ("restoreGridItem" in dragState) {
            dragState.restoreGridItem();
        }
        this.adjustGridItem(droppedEl);

        // The position of a grid item did not change if it is in its original
        // grid and if it still has the same grid-area.
        if (droppedEl.classList.contains("o_grid_item")) {
            dragState.hasSamePositionAsStart = () => {
                const parentEl = droppedEl.parentElement;
                const gridArea = droppedEl.style.gridArea;
                const { startGridEl, startGridArea } = dragState;
                return parentEl === startGridEl && gridArea === startGridArea;
            };
        }
    }
}
