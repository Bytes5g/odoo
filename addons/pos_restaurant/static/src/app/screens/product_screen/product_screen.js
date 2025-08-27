import { onWillDestroy } from "@odoo/owl";
import { SWITCHSIGN, DECIMAL } from "@point_of_sale/app/components/numpad/numpad";
import { ProductScreen } from "@point_of_sale/app/screens/product_screen/product_screen";
import { useBus } from "@web/core/utils/hooks";
import { patch } from "@web/core/utils/patch";
import { useTrackedAsync } from "@point_of_sale/app/hooks/hooks";

patch(ProductScreen.prototype, {
    /**
     * @override
     */
    setup() {
        super.setup(...arguments);
        this.state.tableBuffer = "";
        this.state.isValidBuffer = true;
        this.doSubmitOrder = useTrackedAsync(() => this.pos.submitOrder());
        useBus(this.numberBuffer, "buffer-update", ({ detail: value }) => {
            this.checkIsValid(value);
        });

        onWillDestroy(() => {
            this.pos.numpadMode = "quantity";
        });
    },
    get nbrOfChanges() {
        return this.pos.getOrderChanges().nbrOfChanges;
    },
    get swapButton() {
        return this.pos.config.module_pos_restaurant && this.pos.config.preparationCategories.size;
    },
    get displayCategoryCount() {
        return this.pos.categoryCount.slice(0, 3);
    },
    get primaryReviewButton() {
        return (
            this.pos.config.module_pos_restaurant &&
            ((!this.pos.getOrder().isEmpty() && !this.primaryOrderButton) ||
                this.pos.getOrder().isDirectSale)
        );
    },
    get primaryOrderButton() {
        return (
            this.pos.getOrderChanges().nbrOfChanges !== 0 && this.pos.config.module_pos_restaurant
        );
    },
    getNumpadButtons() {
        let buttons = super.getNumpadButtons();
        if (this.pos.numpadMode === "table") {
            const toDisable = ["quantity", "discount", "price", SWITCHSIGN.value, DECIMAL.value];
            buttons = buttons.map((button) => ({
                ...button,
                class: `
                    ${button.class}
                    ${toDisable.includes(button.value) ? "disabled" : ""}
                `,
            }));
        }
        return buttons;
    },
    onNumpadClick(buttonValue) {
        super.onNumpadClick(buttonValue);
    },
    setTable() {
        this.pos.numpadMode = "table";
        this.numberBuffer.reset();
    },
    assignOrder() {
        if (this.state.isValidBuffer) {
            this.pos.searchOrder(this.state.tableBuffer);
            this.numberBuffer.reset();
            this.pos.numpadMode = "quantity";
        }
    },
    checkIsValid(buffer) {
        this.state.tableBuffer = buffer;
        const res = this.pos.findTable(buffer);
        this.state.isValidBuffer = Boolean(res);
    },
    async addProductToOrder(product) {
        const config = this.pos.config;
        const posCourses = this.pos.models["pos.course"];
        const restaurantCourseModel = this.pos.models["restaurant.order.course"];
        const order = this.pos.getOrder();

        const availableCategIds = config.iface_available_categ_ids?.map((categ) => categ.id) || [];
        const availablePosCourses = posCourses.filter((course) =>
            course.categoryIds.some((catId) => availableCategIds.includes(catId))
        );

        if (!config.enable_course_allocation || !availablePosCourses.length) {
            return await super.addProductToOrder(product);
        }

        const productCategoryIds = product.parentPosCategIds || [];
        const existingRestaurantCourses = restaurantCourseModel.filter(
            (course) => course.order_id?.uuid === order.uuid
        );

        const existingCourseForProduct = existingRestaurantCourses.find((course) =>
            (course.line_ids[0]?.product_id?.parentPosCategIds || []).some((cat) =>
                productCategoryIds.includes(cat)
            )
        );

        const matchingPosCourse = availablePosCourses.find((course) =>
            course.matchesCategories(productCategoryIds)
        );

        const selectedCourse = order.getSelectedCourse();
        const isSelectedCourseDefault =
            selectedCourse &&
            availablePosCourses.some((course) =>
                (selectedCourse.line_ids[0]?.product_id?.parentPosCategIds || []).some((catId) =>
                    course.categoryIds.includes(catId)
                )
            );

        let createdCourse = null;
        const nextCourseIndex =
            Math.max(...availablePosCourses.map((course) => course.normalizedSequence), 0) + 1;

        const assignDefaultCourseToLines = () => {
            const firstLineCategoryIds = order.lines[0]?.product_id?.parentPosCategIds || [];
            const firstLinePosCourse = availablePosCourses.find((course) =>
                course.matchesCategories(firstLineCategoryIds)
            );
            if (
                order.lines.length > 0 &&
                !firstLinePosCourse &&
                existingRestaurantCourses.length === 0
            ) {
                const otherCourse = restaurantCourseModel.create({
                    order_id: order,
                    index: nextCourseIndex,
                });

                order.lines.forEach((line) => (line.course_id = otherCourse));
            }
        };

        if (
            !existingCourseForProduct &&
            (matchingPosCourse || existingRestaurantCourses.length > 0)
        ) {
            assignDefaultCourseToLines();

            if (matchingPosCourse) {
                const existingCourseWithSameIndex = existingRestaurantCourses.find(
                    (course) => course.index === matchingPosCourse.normalizedSequence
                );
                createdCourse = restaurantCourseModel.create({
                    order_id: order,
                    index: existingCourseWithSameIndex
                        ? order.getNextCourseIndex()
                        : matchingPosCourse.normalizedSequence,
                });

                order.selectCourse(createdCourse);
            } else if (!matchingPosCourse && !isSelectedCourseDefault) {
                order.selectCourse(selectedCourse);
            } else {
                createdCourse = restaurantCourseModel.create({
                    order_id: order,
                    index: nextCourseIndex,
                });

                order.selectCourse(createdCourse);
            }
        } else if (!matchingPosCourse && !isSelectedCourseDefault) {
            order.selectCourse(selectedCourse);
        } else if (existingCourseForProduct) {
            order.selectCourse(existingCourseForProduct);
        }

        order.recomputeOrderData();

        const initialLineCount = order.getOrderlines().length;

        await super.addProductToOrder(product);

        const finalLineCount = order.getOrderlines().length;

        if (createdCourse && finalLineCount === initialLineCount) {
            createdCourse.delete();
        }
    },
});
