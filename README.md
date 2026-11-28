# Restful Booker API tests

Five tests cover token creation and the booking lifecycle: create, read, update and delete. The suite checks status codes, content types and response bodies. The token is reused as a cookie for updates and deletions.

## Run from the terminal

Use Node.js 22 or later. The project has no npm dependencies.

```sh
npm test
```

`npm run test:api` runs the same suite. Tests use the hosted Restful Booker demo by default. Set `BOOKER_BASE_URL` to point to another instance. Each booking scenario creates its own test record and removes it after use.

## Debug in Postman

Import `postman/Restful Booker Debug.postman_collection.json` and run the requests in order. The collection saves the demo token and booking ID so you can inspect each response before continuing. It deletes the booking at the end and checks that the next GET returns 404.

[Restful Booker API docs](https://restful-booker.herokuapp.com/apidoc/index.html)
