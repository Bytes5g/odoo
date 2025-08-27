import { Component, onWillStart, useEffect, useState } from "@odoo/owl";

import { useAutofocus, useService } from "@web/core/utils/hooks";
import { useSequential } from "@mail/utils/common/hooks";
import { useDebounced } from "@web/core/utils/timing";
import { escapeRegExp } from "@web/core/utils/strings";

export class ConversationTagEdit extends Component {
    static components = {};
    static props = ["thread", "autofocus?", "close?", "selectedTags?"];
    static template = "im_livechat.ConversationTagEdit";

    setup() {
        super.setup();
        this.orm = useService("orm");
        this.store = useService("mail.store");
        this.inputRef = useAutofocus();
        this.sequential = useSequential();
        this.state = useState({
            selectableTags: [],
            selectedTags: [...(this.props.selectedTags || [])],
            searchStr: "",
        });
        this.debouncedFetchConversationTags = useDebounced(
            this.fetchConversationTags.bind(this),
            250
        );
        onWillStart(() => {
            this.fetchConversationTags();
        });
        useEffect(
            () => {
                this.debouncedFetchConversationTags();
            },
            () => [this.state.searchStr]
        );
        useEffect(
            () => {
                this.sequential(async () => {
                    const selectedTagIds = this.state.selectedTags.map((tag) => tag.id).sort();
                    await this.orm.write("discuss.channel", [this.props.thread.id], {
                        livechat_conversation_tag_ids: selectedTagIds.length
                            ? selectedTagIds
                            : false,
                    });
                });
            },
            () => [this.state.selectedTags]
        );
    }

    get allSelectableTagNames() {
        return this.state.selectableTags.map((tag) => tag.name);
    }

    get allSelectedTagNames() {
        return this.state.selectedTags.map((tag) => tag.name);
    }

    get remainingSelectableTags() {
        return this.state.selectableTags.filter((tag) => !tag.in(this.state.selectedTags));
    }

    toggleSelectedTag(tag) {
        if (this.state.selectedTags.includes(tag)) {
            this.state.selectedTags = this.state.selectedTags.filter((t) => t !== tag);
        } else {
            this.state.selectedTags = [...this.state.selectedTags, tag];
        }
    }

    async fetchConversationTags() {
        const results = await this.sequential(() =>
            this.orm.searchRead(
                "im_livechat.conversation.tag",
                [["name", "ilike", this.state.searchStr]],
                ["id", "name"],
                { limit: 15 }
            )
        );
        if (!results) {
            return;
        }
        const result = this.store["im_livechat.conversation.tag"].insert(results);
        this.state.selectableTags = [...result];
    }

    onKeydownSearchInput(ev) {
        if (ev.key === "Enter") {
            ev.preventDefault();
            this.onClickCreateToggle();
        }
    }

    onClickFooterSelectedTag(tag) {
        this.state.selectedTags = this.state.selectedTags.filter((t) => t !== tag);
    }

    async onClickCreateToggle() {
        const tagName = this.state.searchStr.trim();
        const existingSelectableTag = this.state.selectableTags.find((tag) => tag.name === tagName);
        if (this.state.selectedTags.includes(existingSelectableTag)) {
            return;
        }
        if (existingSelectableTag && !this.state.selectedTags.includes(existingSelectableTag)) {
            this.toggleSelectedTag(existingSelectableTag);
            this.state.searchStr = "";
            return;
        }
        const [tagId] = await this.orm.create("im_livechat.conversation.tag", [
            { name: escapeRegExp(tagName) },
        ]);
        const newTag = this.store["im_livechat.conversation.tag"].insert({
            id: tagId,
            name: tagName,
        });
        this.state.selectableTags = [newTag, ...this.state.selectableTags];
        this.state.selectedTags = [newTag, ...this.state.selectedTags];
        this.state.searchStr = "";
    }
}
