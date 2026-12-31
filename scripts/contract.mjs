import { writeFileSync } from 'node:fs'
import { z } from 'zod'
import { stringify } from 'yaml'
import * as dto from '../src/shared/schema.ts'
const schemas = {}
function register(name, schema) {
  const json = z.toJSONSchema(schema, { target: 'draft-2020-12' })
  delete json.$schema
  schemas[name] = json
}
const ref = (name) => ({ $ref: '#/components/schemas/' + name })
const content = (name) => ({ 'application/json': { schema: ref(name) } })
for (const name of ['session', 'login', 'settings', 'finish']) register(name, dto[name])
register('error', z.object({ status: z.int(), message: z.string() }))
const fields = { settings: ref('settings') }
const paths = {}
const root = '/workspaces/{workspace}'
const parameter = (name, schema) => ({ name, in: 'query', schema })
const query = [
  parameter('q', { type: 'string' }),
  parameter('status', { type: 'string' }),
  parameter('studentId', { type: 'integer', minimum: 1 }),
  parameter('sort', { enum: ['asc', 'desc'], type: 'string' }),
  parameter('page', { type: 'integer', minimum: 1, default: 1 }),
  parameter('size', { type: 'integer', minimum: 1, maximum: 100, default: 20 }),
]
function add(path, method, response, body, code = 200, filters = []) {
  const parameters = [...path.matchAll(/{(\w+)}/g)]
    .map(([, name]) => ({
      name,
      in: 'path',
      required: true,
      schema: name === 'id' ? { type: 'integer', minimum: 1 } : { type: 'string' },
    }))
    .concat(filters)
  const responses = {
    [code]: { description: 'Success', ...(response && { content: content(response) }) },
  }
  for (const status of [400, 401, 403, 404, 409, 422, 500])
    responses[status] = {
      description: {
        400: 'Bad request',
        401: 'Session required',
        403: 'Workspace forbidden',
        404: 'Missing',
        409: 'Linked records',
        422: 'Invalid fields',
        500: 'Server error',
      }[status],
      content: content('error'),
    }
  paths[path] ??= {}
  paths[path][method] = {
    parameters,
    responses,
    ...(body && { requestBody: { required: true, content: content(body) } }),
    ...(body === 'login' && { security: [] }),
  }
}
add('/session', 'get', 'session')
add('/session', 'post', 'session', 'login')
add('/session', 'delete', null, null, 204)
add(root, 'get', 'workspace')
add(root + '/settings', 'get', 'settings')
add(root + '/settings', 'put', 'mutation', 'settings')
for (const [key, entity] of Object.entries(dto.entities)) {
  register(key + 'Input', entity)
  register(key, dto.records[key])
  fields[key] = { type: 'array', items: ref(key) }
  schemas[key + 'List'] = {
    type: 'object',
    properties: {
      items: fields[key],
      page: { type: 'integer' },
      size: { type: 'integer' },
      total: { type: 'integer' },
    },
    required: ['items', 'page', 'size', 'total'],
  }
  const path = root + '/' + key
  add(
    path,
    'get',
    key + 'List',
    null,
    200,
    key === 'students'
      ? [
          ...query.filter((p) => p.name !== 'studentId'),
          parameter('subject', { type: 'string' }),
          parameter('orderBy', { type: 'string', enum: ['name', 'next'] }),
        ]
      : query,
  )
  add(path, 'post', 'mutation', key + 'Input', 201)
  add(path + '/{id}', 'get', key)
  add(path + '/{id}', 'put', 'mutation', key + 'Input')
  add(path + '/{id}', 'delete', 'mutation')
}
schemas.workspace = { type: 'object', properties: fields, required: Object.keys(fields) }
schemas.mutation = {
  type: 'object',
  required: ['changes'],
  properties: {
    changes: {
      type: 'object',
      properties: fields,
      description: 'Only affected records, merged by ID. Arrays contain upserts, not replacements.',
    },
    removed: {
      type: 'object',
      required: ['kind', 'id'],
      properties: { kind: { enum: Object.keys(dto.entities) }, id: { type: 'integer', minimum: 1 } },
    },
  },
}
const download = root + '/materials/{id}/file'
add(download, 'get', null)
paths[download].get.responses[200].content = {
  'application/octet-stream': { schema: { type: 'string', format: 'binary' } },
}
add(root + '/lessons/{id}/finish', 'post', 'mutation', 'finish')
schemas.finish.properties = { lesson: ref('lessonsInput'), assignment: ref('homeworkInput') }
const spec = {
  openapi: '3.1.0',
  info: { title: 'TutorFlow · draft', version: '0.2.0' },
  servers: [{ url: '/api/v1' }],
  security: [{ session: [] }],
  paths,
  components: {
    securitySchemes: {
      session: {
        type: 'apiKey',
        in: 'cookie',
        name: 'session',
        description: 'Provisional. Requires backend approval.',
      },
    },
    schemas,
  },
}
writeFileSync('docs/openapi.yaml', stringify(spec, { aliasDuplicateObjects: false }))
