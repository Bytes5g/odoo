import { registry } from "@web/core/registry";
import { Base } from "@point_of_sale/app/models/related_models";
import { _t } from "@web/core/l10n/translation";

export class RestaurantOrderCourse extends Base {
    static pythonModel = "restaurant.order.course";

    get name() {
        if (this.order_id.config.enable_course_allocation && this.models["pos.course"].length) {
            return this.getDefaultCourseName();
        }
        return _t("Course") + " " + this.index;
    }
    getDefaultCourseName() {
        const firstLine = this.line_ids[0];
        const lineCategories = firstLine?.product_id?.parentPosCategIds || [];

        const matchingCourse = this.models["pos.course"].find((course) =>
            course.categoryIds.some((catId) => lineCategories.includes(catId))
        );

        return matchingCourse ? matchingCourse.courseName : _t("Course") + " " + this.index;
    }
    isSelected() {
        return this.order_id?.uiState.selected_course_uuid === this.uuid;
    }
    get lines() {
        return this.line_ids;
    }
    isEmpty() {
        return this.line_ids?.length === 0;
    }
    isReadyToFire() {
        return !this.fired && !this.isEmpty();
    }
    isNew() {
        return typeof this.id === "string";
    }
}

registry
    .category("pos_available_models")
    .add(RestaurantOrderCourse.pythonModel, RestaurantOrderCourse);
