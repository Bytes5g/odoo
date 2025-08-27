import { BaseOptionComponent } from "@html_builder/core/utils";

export class BaseVisibilityOption extends BaseOptionComponent {
    static template = "website.BaseVisibilityOption";
    static props = {
        action: { type: String, optional: true },
        bgOption: { type: String, optional: true },
        doesPageOptionExist: { type: Function, optional: true },
        label: { type: String },
        level: { type: Number, optional: true },
        setPageWebsiteDirty: { type: String, optional: true },
        textColorOption: { type: String, optional: true },
    };
    static defaultProps = {
        action: "setPageWebsiteDirty",
    };
}
