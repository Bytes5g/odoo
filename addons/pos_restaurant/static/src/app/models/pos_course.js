import { registry } from "@web/core/registry";
import { Base } from "@point_of_sale/app/models/related_models";
import { _t } from "@web/core/l10n/translation";

export class PosCourse extends Base {
    static pythonModel = "pos.course";

    static _normalizedSequences = new Map();

    get courseName() {
        return _t(this.name);
    }

    get categoryIds() {
        return Object.values(this.raw.category_ids);
    }

    get normalizedSequence() {
        const availableCourses = this.getAvailableCourses(
            this.models["pos.course"],
            this.models["pos.config"]
                .getFirst()
                .iface_available_categ_ids?.map((categ) => categ.id) || []
        );

        const cacheKey = availableCourses
            .map((c) => c.id)
            .sort()
            .join("-");

        if (!PosCourse._normalizedSequences.has(cacheKey)) {
            PosCourse._calculateNormalizedSequences(availableCourses, cacheKey);
        }

        return PosCourse._normalizedSequences.get(cacheKey).get(this.id);
    }

    static _calculateNormalizedSequences(availableCourses, cacheKey) {
        const sortedCourses = [...availableCourses].sort((a, b) => a.sequence - b.sequence);

        const normalizedMap = new Map();
        sortedCourses.forEach((course, index) => {
            normalizedMap.set(course.id, index + 1);
        });

        PosCourse._normalizedSequences.set(cacheKey, normalizedMap);
    }

    matchesCategories(categoryIds) {
        return this.categoryIds.some((catId) => categoryIds.includes(catId));
    }

    getAvailableCourses(posCourses, availableCategIds) {
        return posCourses.filter((course) =>
            course.categoryIds.some((catId) => availableCategIds.includes(catId))
        );
    }
}

registry.category("pos_available_models").add(PosCourse.pythonModel, PosCourse);
