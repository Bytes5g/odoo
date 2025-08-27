import { BaseOptionComponent, useDomState } from "@html_builder/core/utils";

export class SelectNumberColumn extends BaseOptionComponent {
    static template = "html_builder.SelectNumberColumn";
    static props = {};

    setup() {
        super.setup();
        this.state = useDomState((editingElement) => {
            const columnEls = editingElement.querySelector(":scope > .row")?.children;
            return {
                isCustomColumn:
                    columnEls &&
                    this.env.editor.shared.LayoutColumnOption.areColsCustomized(
                        columnEls,
                        this.env.editor.shared.responsiveLayout.isMobileView(editingElement)
                    ),
                canHaveZeroColumns: editingElement.matches(".s_allow_columns"),
            };
        });
    }
}
