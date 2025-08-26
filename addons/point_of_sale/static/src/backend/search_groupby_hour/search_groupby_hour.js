import { _t } from "@web/core/l10n/translation";
import { patch } from "@web/core/utils/patch";
import { SearchModel } from "@web/search/search_model";

const HOUR_OPTION = { id: "hour", description: _t("Hour"), groupNumber: 1 };

patch(SearchModel.prototype, {
    _getIntervalOptions(searchItem) {
        const base = super._getIntervalOptions(searchItem);
        const isPosOrder = this.resModel === "pos.order" && searchItem.fieldName === "date_order";
        return isPosOrder ? [...base, HOUR_OPTION] : base;
    },
    _getIntervalOptionByIntervalId(intervalId) {
        if (this.resModel === "pos.order" && intervalId === HOUR_OPTION.id) {
            return HOUR_OPTION;
        }
        return super._getIntervalOptionByIntervalId(intervalId);
    },
    _rankInterval(intervalOptionId) {
        if (this.resModel === "pos.order" && intervalOptionId === HOUR_OPTION.id) {
            return super._rankInterval("day") + 1;
        }
        return super._rankInterval(intervalOptionId);
    },
});
