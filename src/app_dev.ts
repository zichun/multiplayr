import express from 'express';
import * as http from 'http';
import * as socketio from 'socket.io';
import * as fs from 'fs';

import webpackDevMiddleware from 'webpack-dev-middleware';
import webpackHotMiddleware from 'webpack-hot-middleware';
import webpack from 'webpack';
import config from '../webpack.config.js';

const app = express();
const server = http.createServer(app);
const io = new socketio.Server(server);
const rootDir = __dirname;

const compiler = webpack(config());
app.use(
    webpackDevMiddleware(compiler, {
        publicPath: '/'
    })
);

app.use(webpackHotMiddleware(compiler));

app.set('port', process.env.PORT || 3000);
app.set('view options', { layout: false, pretty: true });

/**
 * Routes
 */

app.get('/', (req, res) => {
    res.redirect('/host');
});

app.use(express.static(rootDir + '/client/'));

const paths = {
    'host': 'host.html',
    'join': 'join.html',
    'host_p2p': 'host_p2p.html',
    'join_p2p': 'join_p2p.html',
    'stats': 'stats.html',
    'debug': 'debug.html',
    'cards': 'cards.html'
};

for (const key of Object.keys(paths)) {
    const file = paths[key];
    const path = rootDir + '/client/' + file;
    if (fs.existsSync(path)) {
        console.log('Routing /' + key + ' => ' + path);
        app.get('/' + key, (_req, res) => {
            res.sendFile(path);
        });
    }
}

const debugGames = ['avalon', 'coup', 'theoddone', 'decrypto', 'minesweeperflags', 'tictactoepoker', 'ito', 'drawing', 'catchsketch', 'durian', 'startups', 'clever', 'ttykm', 'harmonies', 'quacks', 'parks', 'jibberjabble', 'hooky', 'chinatown', 'hanabi', 'whitehall', 'inhumanconditions'];
debugGames.forEach(game => {
    app.get('/' + game, (req, res) => {
        res.redirect('/debug?game=' + game);
    });
});

//
// Set up socket.io connections
//

import { SocketTransport } from './server/socket.transport';

io.sockets.on('connection', (socket) => {

    const _transport = new SocketTransport(socket);

});

server.listen(app.get('port'), () => {
    console.log('multiplayr server listening on port ' + app.get('port'));
});
