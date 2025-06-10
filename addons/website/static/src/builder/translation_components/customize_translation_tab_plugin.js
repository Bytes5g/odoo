import { Plugin } from "@html_editor/plugin";
import { _t } from "@web/core/l10n/translation";
import { registry } from "@web/core/registry";
import { withSequence } from "@html_editor/utils/resource";
import { TranslateWebpageOption } from "./translate_webpage_option";
import { rpc } from "@web/core/network/rpc";
import { BuilderAction } from "@html_builder/core/builder_action";
import { reactive } from "@odoo/owl";

export class CustomizeTranslationTabPlugin extends Plugin {
    static id = "customizeTranslationTab";
    static shared = ["getTranslationState"];
    resources = {
        builder_actions: {
            TranslateToAction,
        },
        translate_options: [
            withSequence(
                1,
                this.getTranslationOptionBlock("translate-webpage", _t("Translation"), {
                    OptionComponent: TranslateWebpageOption,
                    props: {
                        getTranslationState: () => this.translationState,
                    },
                })
            ),
        ],
    };

    setup() {
        this.translationState = reactive({
            isTranslating: undefined,
        });
    }

    getTranslationState() {
        return this.translationState;
    }

    getTranslationOptionBlock(id, name, options) {
        options.selector = "*";
        return {
            id: id,
            snippetModel: {},
            element: this.document.body,
            options: [options],
            isRemovable: false,
            isClonable: false,
            containerTopButtons: [],
        };
    }
}

class TranslateToAction extends BuilderAction {
    static id = "translateWebpageAI";
    static dependencies = ["customizeTranslationTab"];

    async apply({ editingElement: bodyEl }) {
        const translationState = this.dependencies.customizeTranslationTab.getTranslationState();
        try {
            translationState.isTranslating = true;
            const language = this.services.website.currentWebsite.metadata.langName;
            const translationChunks = this.generateTranslationChunks(bodyEl);
            if (translationChunks.length === 0) {
                this.showNotification(
                    _t("No translatable content found in the current webpage."),
                    _t("Translation Info"),
                    "info"
                );
                return;
            }
            const responses = await this.runTranslationChunks(translationChunks, language);
            const numOfFailedTranslationNodes = this.applyTranslationsToDOM(
                translationChunks,
                responses
            );
            if (numOfFailedTranslationNodes > 0) {
                this.showNotification(
                    `${numOfFailedTranslationNodes}` +
                        _t("text blocks could not be translated. Please try again."),
                    _t("Translation Error"),
                    "danger"
                );
            }
        } finally {
            translationState.isTranslating = false;
        }
    }

    isSkippableText(text) {
        const trimmed = text.trim();
        const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const PHONE_REGEX = /^[+\d][\d\s\-().]{6,}$/;
        const URL_REGEX = /^(https?:\/\/)?([\w-]+\.)+[\w-]+(:\d+)?(\/[\w\-./?%&=]*)?(#\S*)?$/i;
        const LETTER_OR_NUMBER_REGEX = /\p{L}|\p{N}/u;
        return (
            !LETTER_OR_NUMBER_REGEX.test(trimmed) ||
            EMAIL_REGEX.test(trimmed) ||
            PHONE_REGEX.test(trimmed) ||
            URL_REGEX.test(trimmed)
        );
    }

    /**
     * Collect translatable text nodes in the DOM and group them into chunks.
     * Each chunk’s combined text length is limited to `limit` chars for API safety.
     *
     * @param {HTMLElement} containerEl - Root element (page body)
     * @param {number} limit - Max characters per chunk (default 2000)
     * @return {Array<Array>} List of chunks [{el, id, originalText}]
     */
    generateTranslationChunks(containerEl, limit = 2000) {
        const elements = Array.from(
            containerEl.querySelectorAll("[data-oe-translation-state='to_translate']")
        ).filter(
            (el) =>
                !el.closest(".o_not_editable, .o_frontend_to_backend_buttons") &&
                !el.classList.contains("o_translatable_attribute")
        );
        const translationChunks = [];
        let currentChunk = [];
        let currentChunkLength = 0;
        const WRAPPER_TEMPLATE = '<generatedtext id=""></generatedtext>\n';
        const WRAPPER_LENGTH = WRAPPER_TEMPLATE.length;
        let id = 1;
        for (const el of elements) {
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            while (walker.nextNode()) {
                const node = walker.currentNode;
                const text = node.textContent.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
                if (!text || this.isSkippableText(text)) {
                    continue;
                }
                const wrappedTextSize = String(id).length + text.length + WRAPPER_LENGTH;
                if (currentChunkLength + wrappedTextSize > limit && currentChunk.length) {
                    translationChunks.push(currentChunk);
                    currentChunk = [];
                    currentChunkLength = 0;
                }
                currentChunk.push({ el: node, id: id++, originalText: text });
                currentChunkLength += wrappedTextSize;
            }
        }
        if (currentChunk.length) {
            translationChunks.push(currentChunk);
        }
        return translationChunks;
    }

    /**
     * Translate each chunk by sending RPC requests with limited concurrency.
     *
     * @param {Array} translationChunks - List of chunks
     * @param {string} language - Target language code
     * @return {Promise<Array>} Server responses for each chunk
     */
    async runTranslationChunks(translationChunks, language) {
        const systemMessage = {
            role: "system",
            content:
                "You are a translation assistant. Your goal is to translate multiple blocks of text.\n" +
                "Instructions:\n" +
                '- Each block is wrapped with <generatedtext id="X">...</generatedtext>\n' +
                "- Return all blocks translated using the same format.\n" +
                "- Do not add HTML or comments.",
        };
        const tasks = translationChunks.map((chunk) => async () => {
            const prompt = chunk
                .map((t) => `<generatedtext id="${t.id}">${t.originalText}</generatedtext>`)
                .join("\n");
            const conversation = [
                systemMessage,
                { role: "user", content: `Translate the following to ${language}:\n\n${prompt}` },
            ];
            return rpc(
                "/html_editor/generate_text",
                {
                    prompt,
                    conversation_history: conversation,
                },
                { silent: true }
            );
        });
        const concurrencyLimit = 5;
        const allResults = [];
        const executing = new Set();
        for (const task of tasks) {
            if (executing.size >= concurrencyLimit) {
                await Promise.race(executing);
            }
            const promise = task().finally(() => executing.delete(promise));
            executing.add(promise);
            allResults.push(promise);
        }
        return Promise.all(allResults);
    }

    /**
     * Parse translation responses and update DOM nodes in-place.
     * If any block fails, marks entire operation as failed.
     *
     * @param {Array} translationChunks - Original chunks
     * @param {Array} responses - Translated text responses
     * @return {boolean} True if successful, False if errors
     */
    applyTranslationsToDOM(translationChunks, responses) {
        const translationMap = new Map();
        let numOfFailedTranslationNodes = 0;
        for (const chunk of translationChunks) {
            for (const task of chunk) {
                translationMap.set(task.id.toString(), task.el);
            }
        }
        const parser = new DOMParser();
        for (const response of responses) {
            const doc = parser.parseFromString(response, "text/html");
            const generatedTexts = doc.querySelectorAll("generatedtext");
            for (const genText of generatedTexts) {
                const id = genText.getAttribute("id");
                const translated = genText.textContent || "";
                const node = translationMap.get(id);
                if (!node || !translated.trim()) {
                    numOfFailedTranslationNodes++;
                    continue;
                }
                node.textContent = translated.trim();
                const parentEl = node.parentElement?.closest("[data-oe-translation-state]");
                if (parentEl) {
                    parentEl.dataset.oeTranslationState = "translated";
                }
            }
        }
        return numOfFailedTranslationNodes;
    }

    showNotification(message, title, type) {
        this.services.notification.add(message, {
            title: title,
            type,
            sticky: true,
        });
    }
}

registry
    .category("translation-plugins")
    .add(CustomizeTranslationTabPlugin.id, CustomizeTranslationTabPlugin);
