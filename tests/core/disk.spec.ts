/*
 * flydrive
 *
 * (c) FlyDrive
 *
 * For the full copyright and license information, please view the LICENSE
 * file that was distributed with this source code.
 */

import { join } from 'node:path'
import getStream from 'get-stream'
import { test } from '@japa/runner'
import { createReadStream } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { Readable } from 'node:stream'

import { Disk } from '../../src/disk.js'
import * as errors from '../../src/errors.js'
import { FSDriver } from '../../drivers/fs/driver.js'
import type { WriteOptions } from '../../src/types.js'

test.group('Disk | get', () => {
  test('get file contents using the underlying driver', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)
    assert.equal(await disk.get(key), contents)
  })

  test('wrap driver errors to a generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const key = 'hello.txt'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    try {
      await disk.get(key)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_READ_FILE)
      assert.equal(error.message, 'Cannot read file from location "hello.txt"')
      assert.match(error.cause.message, /ENOENT: no such file or directory, open/)
    }
  })
})

test.group('Disk | getStream', () => {
  test('get file contents as a stream', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)
    assert.equal(await getStream(await disk.getStream(key)), contents)
  })

  test('do not wrap stream errors into generic error', async ({ fs, assert }) => {
    assert.plan(2)
    const key = 'hello.txt'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    try {
      await getStream(await disk.getStream(key))
    } catch (error: any) {
      assert.notInstanceOf(error, errors.E_CANNOT_READ_FILE)
      assert.match(error.message, /ENOENT: no such file or directory, open/)
    }
  })
})

test.group('Disk | getBytes', () => {
  test('get file contents as array buffer', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    await fdfs.put(key, contents)
    const disk = new Disk(fdfs)

    assert.equal(new TextDecoder().decode(await disk.getBytes(key)), contents)
  })

  test('wrap driver errors to a generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const key = 'hello.txt'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    try {
      await disk.getBytes(key)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_READ_FILE)
      assert.equal(error.message, 'Cannot read file from location "hello.txt"')
      assert.match(error.cause.message, /ENOENT: no such file or directory, open/)
    }
  })
})

test.group('Disk | getMetaData', () => {
  test('get file metadata', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)
    const metaData = await disk.getMetaData(key)

    assert.match(metaData.etag, /W/)
    assert.isTrue(metaData.lastModified instanceof Date)
    assert.containsSubset(metaData, {
      contentLength: 11,
      contentType: 'text/plain',
    })
  })

  test('return cached metadata when exists', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    await fdfs.put(key, contents)
    const disk = new Disk(fdfs)

    const file = disk.fromSnapshot({
      key,
      name: key,
      contentLength: 11,
      contentType: 'image/png',
      etag: 'foo',
      lastModified: new Date().toISOString(),
    })
    const metaData = await file.getMetaData()

    assert.equal(metaData.etag, 'foo')
    assert.isTrue(metaData.lastModified instanceof Date)
    assert.containsSubset(metaData, {
      contentLength: 11,
      contentType: 'image/png',
    })
  })

  test('wrap driver errors to a generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const key = 'hello.txt'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    try {
      await disk.getMetaData(key)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_GET_METADATA)
      assert.equal(error.message, 'Unable to retrieve metadata of file at location "hello.txt"')
      assert.match(error.cause.message, /ENOENT: no such file or directory/)
    }
  })
})

test.group('Disk | exists', () => {
  test('return true when file exists', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)
    assert.isTrue(await disk.exists(key))
  })

  test('wrap driver errors to a generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const key = 'hello.txt'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)
    fdfs.exists = function () {
      throw new Error('Failed')
    }

    try {
      await disk.exists(key)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_CHECK_FILE_EXISTENCE)
      assert.equal(error.message, 'Unable to check existence for file at location "hello.txt"')
      assert.match(error.cause.message, /Failed/)
    }
  })
})

test.group('Disk | getVisibility', () => {
  test('get file visibility', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)
    const visibility = await disk.getVisibility(key)
    assert.equal(visibility, 'public')
  })

  test('wrap driver errors to a generic error', async ({ fs, assert }) => {
    const key = 'hello.txt'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    fdfs.getVisibility = function () {
      throw new Error('Failed')
    }

    const disk = new Disk(fdfs)
    try {
      await disk.getVisibility(key)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_GET_METADATA)
      assert.equal(error.message, 'Unable to retrieve metadata of file at location "hello.txt"')
      assert.match(error.cause.message, /Failed/)
    }
  })
})

test.group('Disk | getUrl', () => {
  test('get file url from the underlying driver', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({
      location: fs.baseUrl,
      visibility: 'public',
      urlBuilder: {
        async generateURL(fileKey) {
          return `/assets/${fileKey}`
        },
      },
    })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)
    assert.equal(await disk.getUrl(key), '/assets/hello.txt')
  })

  test('wrap driver errors into generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({
      location: fs.baseUrl,
      visibility: 'public',
    })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)

    try {
      await disk.getUrl(key)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_GENERATE_URL)
      assert.equal(error.message, 'Cannot generate URL for file at location "hello.txt"')
      assert.equal(error.cause.message, 'Cannot generate URL. The "fs" driver does not support it')
    }
  })
})

test.group('Disk | getSignedUrl', () => {
  test('get file url from the underlying driver', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({
      location: fs.baseUrl,
      visibility: 'public',
      urlBuilder: {
        async generateSignedURL(fileKey) {
          return `/assets/${fileKey}`
        },
      },
    })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)
    assert.equal(await disk.getSignedUrl(key), '/assets/hello.txt')
  })

  test('wrap driver errors into generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({
      location: fs.baseUrl,
      visibility: 'public',
    })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)

    try {
      await disk.getSignedUrl(key)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_GENERATE_URL)
      assert.equal(error.message, 'Cannot generate URL for file at location "hello.txt"')
      assert.equal(
        error.cause.message,
        'Cannot generate signed URL. The "fs" driver does not support it'
      )
    }
  })
})

test.group('Disk | getSignedUploadUrl', () => {
  test('get file upload url from the underlying driver', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({
      location: fs.baseUrl,
      visibility: 'public',
      urlBuilder: {
        async generateSignedUploadURL(fileKey) {
          return `/assets/${fileKey}`
        },
      },
    })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)
    assert.equal(await disk.getSignedUploadUrl(key), '/assets/hello.txt')
  })

  test('wrap driver errors into generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({
      location: fs.baseUrl,
      visibility: 'public',
    })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)

    try {
      await disk.getSignedUploadUrl(key)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_GENERATE_URL)
      assert.equal(error.message, 'Cannot generate URL for file at location "hello.txt"')
      assert.equal(
        error.cause.message,
        'Cannot generate signed upload URL. The "fs" driver does not support it'
      )
    }
  })
})

test.group('Disk | put', () => {
  test('create a new file', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    await disk.put(key, contents)
    assert.equal(await disk.get(key), contents)
  })

  test('wrap driver errors to a generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    fdfs.put = function () {
      throw new Error('Put operation failed')
    }

    try {
      await disk.put(key, contents)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_WRITE_FILE)
      assert.equal(error.message, 'Cannot write file at location "hello.txt"')
      assert.equal(error.cause.message, 'Put operation failed')
    }
  })
})

test.group('Disk | putStream', () => {
  test('create a new file from readable stream', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    await fs.create('hello_tmp.txt', contents)
    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    await disk.putStream(key, createReadStream(join(fs.basePath, 'hello_tmp.txt')))
    assert.equal(await disk.get(key), contents)
  })

  test('wrap driver errors to a generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const key = 'hello.txt'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    try {
      await disk.putStream(key, createReadStream(join(fs.basePath, 'hello_tmp.txt')))
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_WRITE_FILE)
      assert.equal(error.message, 'Cannot write file at location "hello.txt"')
      assert.match(error.cause.message, /ENOENT: no such file or directory/)
    }
  })
})

test.group('Disk | copy', () => {
  test('copy file within the same root location', async ({ fs, assert }) => {
    const source = 'hello.txt'
    const desintation = 'bar.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    await disk.put(source, contents)
    await disk.copy(source, desintation)
    assert.equal(await disk.get(desintation), contents)
  })

  test('wrap driver errors to a generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const source = 'hello.txt'
    const desintation = 'bar.txt'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    try {
      await disk.copy(source, desintation)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_COPY_FILE)
      assert.equal(error.message, 'Cannot copy file from "hello.txt" to "bar.txt"')
      assert.match(error.cause.message, /ENOENT: no such file or directory/)
    }
  })
})

test.group('Disk | local filesystem', () => {
  test('preserve putStream overrides with {$self}')
    .with(['copyFromFs', 'moveFromFs'] as const)
    .run(async ({ fs, assert }, method) => {
      const options = { contentType: 'text/plain' }
      class TransformedDisk extends Disk {
        async putStream(key: string, contents: Readable, writeOptions?: WriteOptions) {
          assert.equal(key, '..name..')
          assert.strictEqual(writeOptions, options)
          const text = await getStream(contents)
          return super.putStream(key, Readable.from([text.toUpperCase()]), writeOptions)
        }
      }

      await fs.create('source.txt', 'lowercase content')
      const driver = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
      const putStream = driver.putStream.bind(driver)
      driver.putStream = (key, contents, writeOptions) => {
        assert.equal(key, '.name.')
        assert.strictEqual(writeOptions, options)
        return putStream(key, contents, writeOptions)
      }
      const disk = new TransformedDisk(driver)

      await disk[method](new URL('source.txt', fs.baseUrl), '..name..', options)
      await assert.fileEquals('.name.', 'LOWERCASE CONTENT')
      if (method === 'copyFromFs') {
        await assert.fileExists('source.txt')
      } else {
        await assert.fileNotExists('source.txt')
      }
    })

  test('close the source stream after key rejection with {$self}')
    .with(['copyFromFs', 'moveFromFs'] as const)
    .run(async ({ fs, assert }, method) => {
      await fs.create('source.txt', 'retained source')
      const disk = new Disk(new FSDriver({ location: fs.baseUrl, visibility: 'public' }))
      const putStream = disk.putStream.bind(disk)
      let sourceStream: Readable
      let closed: Promise<void>
      disk.putStream = (key, contents, options) => {
        sourceStream = contents
        closed = new Promise((resolve) => contents.once('close', resolve))
        return putStream(key, contents, options)
      }

      for (const [key, ErrorClass] of [
        ['#1', errors.E_UNALLOWED_CHARACTERS],
        ['../outside', errors.E_PATH_TRAVERSAL_DETECTED],
        ['/', errors.E_INVALID_KEY],
      ] as const) {
        await assert.rejects(() => disk[method](new URL('source.txt', fs.baseUrl), key), ErrorClass)
        assert.isTrue(sourceStream!.destroyed)
        await closed!
        assert.isTrue(sourceStream!.closed)
        await assert.fileEquals('source.txt', 'retained source')
      }
    })

  test('reject invalid destination without an unhandled stream error with {$self}')
    .with(['copyFromFs', 'moveFromFs'])
    .run(({ fs, assert }, method) => {
      const result = spawnSync(
        process.execPath,
        [
          '--import=@poppinss/ts-exec',
          '--input-type=module',
          '--eval',
          `
        import assert from 'node:assert/strict'
        import { Disk } from './src/disk.js'
        import * as errors from './src/errors.js'
        import { FSDriver } from './drivers/fs/driver.js'

        const disk = new Disk(new FSDriver({ location: process.argv[1], visibility: 'public' }))
        await assert.rejects(
          disk[process.argv[2]](new URL('missing.txt', process.argv[1]), '#1'),
          errors.E_UNALLOWED_CHARACTERS
        )
        `,
          fs.baseUrl.href,
          method,
        ],
        { cwd: fileURLToPath(new URL('../../', import.meta.url)), encoding: 'utf8', timeout: 10000 }
      )

      assert.isUndefined(result.error)
      assert.isNull(result.signal)
      assert.equal(result.status, 0, result.stderr)
    })

  test('copy a local file from a {$self} source')
    .with(['string', 'URL'])
    .run(async ({ fs, assert }, sourceType) => {
      const contents = 'Hello world'
      await fs.create('hello_tmp.txt', contents)
      const source = new URL('hello_tmp.txt', fs.baseUrl)
      const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
      const disk = new Disk(fdfs)
      const options = { contentType: 'text/plain' }
      const putStream = fdfs.putStream.bind(fdfs)
      fdfs.putStream = (key, stream, writeOptions) => {
        assert.strictEqual(writeOptions, options)
        assert.equal(key, 'hello.txt')
        return putStream(key, stream, writeOptions)
      }

      await disk.copyFromFs(
        sourceType === 'URL' ? source : fileURLToPath(source),
        './hello.txt',
        options
      )
      assert.equal(await disk.get('hello.txt'), contents)
      await assert.fileExists('hello_tmp.txt')
    })

  test('move a local file after copying it', async ({ fs, assert }) => {
    const contents = 'Hello world'
    await fs.create('hello_tmp.txt', contents)
    const disk = new Disk(new FSDriver({ location: fs.baseUrl, visibility: 'public' }))

    await disk.moveFromFs(new URL('hello_tmp.txt', fs.baseUrl), 'hello.txt')
    assert.equal(await disk.get('hello.txt'), contents)
    await assert.fileNotExists('hello_tmp.txt')
  })

  test('wrap missing source errors with {$self}')
    .with(['copyFromFs', 'moveFromFs'] as const)
    .run(async ({ fs, assert }, method) => {
      assert.plan(3)
      const disk = new Disk(new FSDriver({ location: fs.baseUrl, visibility: 'public' }))

      try {
        await disk[method](new URL('missing.txt', fs.baseUrl), 'hello.txt')
      } catch (error: any) {
        assert.instanceOf(error, errors.E_CANNOT_WRITE_FILE)
        assert.equal(error.message, 'Cannot write file at location "hello.txt"')
        assert.equal(error.cause.code, 'ENOENT')
      }
    })
})

test.group('Disk | move', () => {
  test('move file within the same root location', async ({ fs, assert }) => {
    const source = 'hello.txt'
    const desintation = 'bar.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    await disk.put(source, contents)
    await disk.move(source, desintation)
    assert.equal(await disk.get(desintation), contents)
    assert.isFalse(await disk.exists(source))
  })

  test('wrap driver errors to a generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const source = 'hello.txt'
    const desintation = 'bar.txt'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    try {
      await disk.move(source, desintation)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_MOVE_FILE)
      assert.equal(error.message, 'Cannot move file from "hello.txt" to "bar.txt"')
      assert.match(error.cause.message, /ENOENT: no such file or directory/)
    }
  })
})

test.group('Disk | DriveFile | toSnapshot', () => {
  test('generate file snapshot', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    await fdfs.put(key, contents)

    const disk = new Disk(fdfs)
    const snapshot = await disk.file(key).toSnapshot()

    assert.match(snapshot.etag, /W/)
    assert.isTrue(typeof snapshot.lastModified === 'string')
    assert.containsSubset(snapshot, {
      key: 'hello.txt',
      name: 'hello.txt',
      contentLength: 11,
      contentType: 'text/plain',
    })
  })
})

test.group('Disk | delete', () => {
  test('delete an existing file', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    await disk.put(key, contents)
    await disk.delete(key)
    assert.isFalse(await disk.exists(key))
  })

  test('wrap driver errors to a generic error', async ({ fs, assert }) => {
    assert.plan(3)
    const key = 'hello.txt'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    fdfs.delete = function () {
      throw new Error('Delete operation failed')
    }

    try {
      await disk.delete(key)
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_DELETE_FILE)
      assert.equal(error.message, 'Cannot delete file at location "hello.txt"')
      assert.equal(error.cause.message, 'Delete operation failed')
    }
  })
})

test.group('Disk | deleteAll', () => {
  test('delete all files', async ({ fs, assert }) => {
    const key = 'hello.txt'
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    await disk.put(key, contents)
    await disk.deleteAll()
    assert.isFalse(await disk.exists(key))
  })

  test('wrap driver errors to a generic error', async ({ fs, assert }) => {
    assert.plan(3)

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)

    fdfs.deleteAll = function () {
      throw new Error('Delete operation failed')
    }

    try {
      await disk.deleteAll()
    } catch (error: any) {
      assert.instanceOf(error, errors.E_CANNOT_DELETE_DIRECTORY)
      assert.equal(error.message, 'Cannot delete directory at location "/"')
      assert.equal(error.cause.message, 'Delete operation failed')
    }
  })
})

test.group('Disk | listAll', () => {
  test('list all files', async ({ fs, assert }) => {
    const keys = ['hello.txt', 'foo/bar/hello.txt', 'baz/hello.txt']
    const contents = 'Hello world'

    const fdfs = new FSDriver({ location: fs.baseUrl, visibility: 'public' })
    const disk = new Disk(fdfs)
    for (const key of keys) {
      await disk.put(key, contents)
    }

    const { objects } = await disk.listAll('/', { recursive: true })
    assert.deepEqual(Array.from(objects), [
      {
        isDirectory: false,
        isFile: true,
        name: 'hello.txt',
        key: 'baz/hello.txt',
      },
      {
        isDirectory: false,
        isFile: true,
        name: 'hello.txt',
        key: 'foo/bar/hello.txt',
      },
      {
        isDirectory: false,
        isFile: true,
        name: 'hello.txt',
        key: 'hello.txt',
      },
    ])
  })
})
