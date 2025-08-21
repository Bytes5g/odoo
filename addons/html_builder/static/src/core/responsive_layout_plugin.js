import { Plugin } from "@html_editor/plugin";
import { SIZES, MEDIAS_BREAKPOINTS } from "@web/core/ui/ui_service";

export class ResponsiveLayoutPlugin extends Plugin {
    static id = "responsiveLayout";
    static shared = ["isMobileView"];
    static defaultConfig = {
        mobileBreakpoint: "lg",
    };

    /**
     * Checks if the view of the targeted element is mobile.
     *
     * @param {HTMLElement} targetEl - target of the editor
     * @returns {boolean}
     */
    isMobileView(targetEl) {
        const infix = this.config.mobileBreakpoint;
        const mobileViewThreshold = MEDIAS_BREAKPOINTS[SIZES[infix.toUpperCase()]].minWidth;
        const clientWidth =
            targetEl.ownerDocument.defaultView?.frameElement?.clientWidth ||
            targetEl.ownerDocument.documentElement.clientWidth;
        return !!clientWidth && clientWidth < mobileViewThreshold;
    }
}
