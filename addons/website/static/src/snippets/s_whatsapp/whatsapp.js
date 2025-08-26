import { Interaction } from "@web/public/interaction";
import { registry } from "@web/core/registry";

export class Whatsapp extends Interaction {
    static selector = ".s_whatsapp";
    dynamicSelectors = {
        ...this.dynamicSelectors,
        chatbox: () => this.el.querySelector("#wa-chatbox"),
        fab: () => this.el.querySelector(".fa-whatsapp"),
        closeBtn: () => this.el.querySelector("#wa-close"),
        sendBtn: () => this.el.querySelector("#wa-send"),
        input: () => this.el.querySelector("#wa-user-message"),
    };
    dynamicContent = {
        fab: { "t-on-click": this.toggleChat },
        closeBtn: { "t-on-click": this.closeChat },
        sendBtn: { "t-on-click": this.sendMessage },
    };

    setup() {
        this.chatbox = this.el.querySelector("#wa-chatbox");
        this.fab = this.el.querySelector(".fa-whatsapp");
        this.closeBtn = this.el.querySelector("#wa-close");
        this.sendBtn = this.el.querySelector("#wa-send");
        this.input = this.el.querySelector("#wa-user-message");
    }

    toggleChat() {
        debugger;
        this.chatbox.classList.toggle("d-none");
    }

    closeChat() {
        this.chatbox.classList.add("d-none");
    }
    sendMessage() {
        const msg = this.input.value.trim();
        if (!msg) return;
        const url = `https://wa.me/${this.el.dataset.whatsappNumber}?text=${encodeURIComponent(msg)}`;
        window.open(url, "_blank");
    }
}

registry
    .category("public.interactions")
    .add("website.whatsapp", Whatsapp);
registry
    .category("public.interactions.edit")
    .add("website.whatsapp", {
        Interaction: Whatsapp,
    });
