import { SNIPPET_SPECIFIC_END } from "@html_builder/utils/option_sequence";
import { Plugin } from "@html_editor/plugin";
import { registry } from "@web/core/registry";
import { _t } from "@web/core/l10n/translation";
import { getCommonAncestor, selectElements } from "@html_editor/utils/dom_traversal";
import { withSequence } from "@html_editor/utils/resource";
import { BuilderAction } from "@html_builder/core/builder_action";

class WhatsappOptionPlugin extends Plugin {
    static id = "whatsappOption";
    static dependencies = ["history"];

    resources = {
        builder_options: [
            {
                template: "website.WhatsappOption",
                selector: ".s_whatsapp",
            }
        ],
        builder_actions: {
            ProfileNameAction,
            ProfileDescriptionAction,
            WhatsappNumberAction,
            DefaultMessageAction,
        },
    };
}

export class ProfileNameAction extends BuilderAction {
    static id = "ProfileName";
    static dependencies = ["whatsappOption"];
    getValue({ editingElement }) {
        return editingElement.dataset["ProfileName"];
    }
    apply({ editingElement, value }) {
        editingElement.querySelector(".agent-name").textContent = value;
        editingElement.dataset["ProfileName"] = value;
        if (value === "") {
            this.services.notification.add(_t("Profile name is not valid"), {
                type: "warning",
            });
        }
    }
}

export class ProfileDescriptionAction extends BuilderAction {
    static id = "ProfileDescription";
    static dependencies = ["whatsappOption"];
    getValue({ editingElement }) {
        return editingElement.dataset["ProfileDescription"];
    }
    apply({ editingElement, value }) {
        editingElement.querySelector(".agent-description").textContent = value;
        editingElement.dataset["ProfileDescription"] = value;
    }
}

export class WhatsappNumberAction extends BuilderAction {
    static id = "WhatsappNumber";
    static dependencies = ["whatsappOption"];
    getValue({ editingElement }) {
        return editingElement.dataset["WhatsappNumber"];
    }
    apply({ editingElement, value }) {
        editingElement.dataset["WhatsappNumber"] = value;
        if (value === "") {
            this.services.notification.add(_t("Contact number is not valid"), {
                type: "warning",
            });
        }
    }
}

export class DefaultMessageAction extends BuilderAction {
    static id = "DefaultMessage";
    static dependencies = ["whatsappOption"];
    getValue({ editingElement }) {
        return editingElement.dataset["DefaultMessage"];
    }
    apply({ editingElement, value }) {
        editingElement.querySelector(".agent-msg").textContent = value;
        editingElement.dataset["DefaultMessage"] = value;
    }
}


registry.category("website-plugins").add(WhatsappOptionPlugin.id, WhatsappOptionPlugin);
