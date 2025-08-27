export const getRow = (el) => el.querySelector(":scope > .row");
/**
 * Gets the first item, whether it has a mobile order or not.
 *
 * @private
 * @param {HTMLCollection} columnEls - elements in the .row container
 * @param {boolean} isMobile
 * @returns {HTMLElement} first HTMLElement in order
 */
export function getFirstItem(columnEls, isMobile) {
    return (isMobile && [...columnEls].find((el) => el.style.order === "0")) || columnEls[0];
}
/**
 * Fill in the gap left by a removed item having a mobile order class.
 *
 * @param {HTMLElement} parentEl the removed item parent
 * @param {Number} itemOrder the removed item mobile order
 */
export function fillRemovedItemGap(parentEl, itemOrder) {
    [...parentEl.children].forEach((el) => {
        const elOrder = parseInt(el.style.order);
        if (elOrder > itemOrder) {
            el.style.order = elOrder - 1;
        }
    });
}
