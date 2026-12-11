import path from 'path';
import config from '@bedrockio/config';
import { TemplateRenderer } from '@bedrockio/templates';
import { getImageUrl, getImageDimensions } from './images.js';
import { Template } from '../models/index.js';

const APP_URL = config.get('APP_URL');

// A renderer remembers each template by the name it was given, not by its
// folder, so each folder gets its own renderer: otherwise sms/welcome.txt
// would be served for email/welcome.md.
const renderers = new Map();

function getRenderer(dir) {
  if (!renderers.has(dir)) {
    renderers.set(
      dir,
      new TemplateRenderer({
        baseUrl: APP_URL,
        helpers: getHelpers(),
        params: {
          // TODO: change to getPublic
          ...config.getAll(),
        },
      }),
    );
  }
  return renderers.get(dir);
}

async function renderTemplate(options) {
  const { dir, ...rest } = resolveOptions(options);
  const template = await resolveTemplateArg(options);

  return getRenderer(dir).run({
    dir,
    template,
    params: {
      ...rest,
      currentYear: new Date().getFullYear(),
      ...options.params,
    },
  });
}

function resolveOptions(options) {
  const { channel } = options;

  let dir;

  if (channel) {
    dir = path.resolve(import.meta.dirname, '../templates', channel);
  }

  return {
    dir,
    ...options,
  };
}

async function resolveTemplateArg(options) {
  const { body, template } = options;

  if (typeof template === 'string' && path.extname(template) !== '') {
    // Return template filename if an extension if found.
    return template;
  } else if (template) {
    const templateBody = await resolveTemplateBody(options);

    // If the template arg is a name then find the template
    // and return the body for the channel. Fall back to the
    // template name to find it as a file.
    return templateBody || template;
  } else {
    return body;
  }
}

async function resolveTemplate(options) {
  const { template: input } = options;

  if (input instanceof Template) {
    return input;
  } else if (typeof input === 'string') {
    return await Template.findOne({
      name: input,
    });
  }
}

async function resolveTemplateBody(options) {
  const template = await resolveTemplate(options);

  if (!template) {
    return;
  }

  const { channel } = options;

  if (!channel) {
    throw new Error('Channel required.');
  }

  const body = template[channel];

  if (!body) {
    throw new Error(`Template body not found for ${template.id}:${channel}`);
  }

  return body;
}

// Helpers

function getHelpers() {
  return {
    // Returns an image URL.
    imageUrl(image) {
      const upload = resolveUpload(image);
      return getImageUrl(upload);
    },

    // Returns a full HTML img tag.
    image(image, params) {
      if (!image) {
        return '';
      }

      const upload = resolveUpload(image);
      let { alt, ...transformParams } = params;

      alt ||= upload.filename;

      const url = getImageUrl(upload, transformParams);
      const dimensions = getImageDimensions(transformParams);

      const attr = {
        src: url,
        alt,
        ...dimensions,
      };

      return ['img', attr];
    },
  };
}

function resolveUpload(arg) {
  if (Array.isArray(arg)) {
    return arg[0];
  }
  return arg;
}

export { renderTemplate, resolveTemplate };
