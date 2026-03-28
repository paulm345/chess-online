// functions/ws.js
// Cloudflare Pages Function — route WebSocket vers le Durable Object

export const onRequest = async (context) => {
  const { request, env } = context;

  if (request.headers.get('Upgrade') !== 'websocket') {
    return new Response('Expected WebSocket', { status: 426 });
  }

  const url = new URL(request.url);
  const action = url.searchParams.get('action');
  let roomId = url.searchParams.get('roomId');

  if (action === 'create') {
    roomId = generateRoomId();
    const id = env.CHESS_ROOM.idFromName(roomId);
    const stub = env.CHESS_ROOM.get(id);
    const newUrl = new URL(request.url);
    newUrl.searchParams.set('roomId', roomId);
    return stub.fetch(new Request(newUrl.toString(), request));
  }

  if (action === 'join' && roomId) {
    const id = env.CHESS_ROOM.idFromName(roomId);
    const stub = env.CHESS_ROOM.get(id);
    return stub.fetch(request);
  }

  return new Response('Missing action or roomId', { status: 400 });
};

function generateRoomId() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let id = '';
  const arr = new Uint8Array(6);
  crypto.getRandomValues(arr);
  for (const b of arr) id += chars[b % chars.length];
  return id;
}

// ─── CHESS ENGINE ────────────────────────────────────────────────────────────

const PIECE_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

function pieceColor(p) { return p ? p[0] : null; }
function pieceType(p) { return p ? p[1] : null; }
function inBounds(r, c) { return r >= 0 && r < 8 && c >= 0 && c < 8; }
function copyBoard(b) { return b.map(r => [...r]); }

function isAttacked(board, r, c, byColor) {
  for (let fr = 0; fr < 8; fr++) {
    for (let fc = 0; fc < 8; fc++) {
      const p = board[fr][fc];
      if (!p || p[0] !== byColor) continue;
      const t = p[1];
      if (t === 'P') {
        const dir = byColor === 'w' ? -1 : 1;
        if (fr + dir === r && (fc - 1 === c || fc + 1 === c)) return true;
      } else if (t === 'N') {
        if ([[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]]
            .some(([dr,dc]) => fr+dr === r && fc+dc === c)) return true;
      } else if (t === 'K') {
        if (Math.abs(fr-r) <= 1 && Math.abs(fc-c) <= 1) return true;
      } else if (t === 'B' || t === 'Q') {
        for (const [dr,dc] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
          let rr=fr+dr, cc=fc+dc;
          while (inBounds(rr,cc)) { if(rr===r&&cc===c) return true; if(board[rr][cc]) break; rr+=dr; cc+=dc; }
        }
      }
      if (t === 'R' || t === 'Q') {
        for (const [dr,dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          let rr=fr+dr, cc=fc+dc;
          while (inBounds(rr,cc)) { if(rr===r&&cc===c) return true; if(board[rr][cc]) break; rr+=dr; cc+=dc; }
        }
      }
    }
  }
  return false;
}

function findKing(board, color) {
  for (let r=0;r<8;r++) for (let c=0;c<8;c++) if(board[r][c]===color+'K') return [r,c];
  return null;
}

function isInCheck(board, color) {
  const k = findKing(board, color);
  return k ? isAttacked(board, k[0], k[1], color==='w'?'b':'w') : false;
}

function getLegalMoves(board, r, c, castling, enPassant) {
  const p = board[r][c]; if(!p) return [];
  const color=p[0], type=p[1], enemy=color==='w'?'b':'w';
  const res = [];
  const tryMove = (nr,nc) => {
    const nb = copyBoard(board); nb[nr][nc]=p; nb[r][c]=null;
    if (!isInCheck(nb, color)) res.push([nr,nc]);
  };
  if (type==='P') {
    const dir=color==='w'?-1:1, startRow=color==='w'?6:1;
    if (inBounds(r+dir,c) && !board[r+dir][c]) {
      tryMove(r+dir,c);
      if (r===startRow && !board[r+2*dir][c]) tryMove(r+2*dir,c);
    }
    for (const dc of [-1,1]) {
      if (!inBounds(r+dir,c+dc)) continue;
      if (board[r+dir][c+dc] && pieceColor(board[r+dir][c+dc])===enemy) tryMove(r+dir,c+dc);
      if (enPassant && enPassant[0]===r+dir && enPassant[1]===c+dc) tryMove(r+dir,c+dc);
    }
  } else if (type==='N') {
    for (const [dr,dc] of [[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]]) {
      const nr=r+dr, nc=c+dc;
      if (inBounds(nr,nc) && pieceColor(board[nr][nc])!==color) tryMove(nr,nc);
    }
  } else if (type==='K') {
    for (const [dr,dc] of [[0,1],[0,-1],[1,0],[-1,0],[1,1],[1,-1],[-1,1],[-1,-1]]) {
      const nr=r+dr, nc=c+dc;
      if (inBounds(nr,nc) && pieceColor(board[nr][nc])!==color) tryMove(nr,nc);
    }
    if (color==='w' && r===7 && !isInCheck(board,'w')) {
      if (castling.wK&&!board[7][5]&&!board[7][6]&&board[7][7]==='wR'&&!isAttacked(board,7,5,'b')&&!isAttacked(board,7,6,'b')) tryMove(7,6);
      if (castling.wQ&&!board[7][3]&&!board[7][2]&&!board[7][1]&&board[7][0]==='wR'&&!isAttacked(board,7,3,'b')&&!isAttacked(board,7,2,'b')) tryMove(7,2);
    }
    if (color==='b' && r===0 && !isInCheck(board,'b')) {
      if (castling.bK&&!board[0][5]&&!board[0][6]&&board[0][7]==='bR'&&!isAttacked(board,0,5,'w')&&!isAttacked(board,0,6,'w')) tryMove(0,6);
      if (castling.bQ&&!board[0][3]&&!board[0][2]&&!board[0][1]&&board[0][0]==='bR'&&!isAttacked(board,0,3,'w')&&!isAttacked(board,0,2,'w')) tryMove(0,2);
    }
  } else if (type==='B'||type==='Q') {
    for (const [dr,dc] of [[1,1],[1,-1],[-1,1],[-1,-1]]) {
      let nr=r+dr, nc=c+dc;
      while(inBounds(nr,nc)) { if(pieceColor(board[nr][nc])===color) break; tryMove(nr,nc); if(board[nr][nc]) break; nr+=dr; nc+=dc; }
    }
  }
  if (type==='R'||type==='Q') {
    for (const [dr,dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      let nr=r+dr, nc=c+dc;
      while(inBounds(nr,nc)) { if(pieceColor(board[nr][nc])===color) break; tryMove(nr,nc); if(board[nr][nc]) break; nr+=dr; nc+=dc; }
    }
  }
  return res;
}

function hasAnyLegalMove(board, color, castling, enPassant) {
  for (let r=0;r<8;r++) for (let c=0;c<8;c++)
    if (pieceColor(board[r][c])===color && getLegalMoves(board,r,c,castling,enPassant).length>0) return true;
  return false;
}

const FILES_ARR = ['a','b','c','d','e','f','g','h'];

function toAlgebraic(board, fr, fc, tr, tc, piece, captured, promotion) {
  const type = pieceType(piece);
  if (type==='K' && Math.abs(fc-tc)===2) return tc>fc ? 'O-O' : 'O-O-O';
  let n = type!=='P' ? type : '';
  if (type==='P' && captured) n += FILES_ARR[fc];
  if (captured) n += 'x';
  n += FILES_ARR[tc] + (8-tr);
  if (promotion) n += '='+promotion;
  return n;
}

function applyMove(g, fr, fc, tr, tc, promotion) {
  const p=g.board[fr][fc], color=p[0], type=pieceType(p);
  const captured=g.board[tr][tc];
  const alg=toAlgebraic(g.board,fr,fc,tr,tc,p,captured,promotion);
  g.board[tr][tc]=promotion?color+promotion:p;
  g.board[fr][fc]=null;
  if (type==='P'&&g.enPassant&&tr===g.enPassant[0]&&tc===g.enPassant[1])
    g.board[color==='w'?tr+1:tr-1][tc]=null;
  g.enPassant=null;
  if (type==='P'&&Math.abs(fr-tr)===2) g.enPassant=[(fr+tr)/2,tc];
  if (type==='K'&&Math.abs(fc-tc)===2) {
    if(tc===6){g.board[fr][5]=g.board[fr][7];g.board[fr][7]=null;}
    if(tc===2){g.board[fr][3]=g.board[fr][0];g.board[fr][0]=null;}
  }
  if (type==='K'){g.castling[color+'K']=false;g.castling[color+'Q']=false;}
  if (type==='R'){
    if(fr===7&&fc===7)g.castling.wK=false; if(fr===7&&fc===0)g.castling.wQ=false;
    if(fr===0&&fc===7)g.castling.bK=false; if(fr===0&&fc===0)g.castling.bQ=false;
  }
  if (captured){if(color==='w')g.capturedByWhite.push(captured);else g.capturedByBlack.push(captured);}
  g.lastMove={fr,fc,tr,tc};
  g.turn=color==='w'?'b':'w';
  if(color==='w') g.moves.push({w:alg,b:''});
  else if(g.moves.length>0) g.moves[g.moves.length-1].b=alg;
}

function getInitialBoard() {
  const b=Array(8).fill(null).map(()=>Array(8).fill(null));
  const back=['R','N','B','Q','K','B','N','R'];
  for(let c=0;c<8;c++){b[0][c]='b'+back[c];b[1][c]='bP';b[6][c]='wP';b[7][c]='w'+back[c];}
  return b;
}

function newGameState(tc) {
  return {
    board:getInitialBoard(), turn:'w', moves:[], lastMove:null,
    status:'playing', winner:null, inCheck:false,
    timers:{w:tc,b:tc}, capturedByWhite:[], capturedByBlack:[],
    castling:{wK:true,wQ:true,bK:true,bQ:true}, enPassant:null,
  };
}

// ─── DURABLE OBJECT ──────────────────────────────────────────────────────────

export class ChessRoom {
  constructor(state, env) {
    this.state = state;
    this.sessions = [];
    this.game = null;
    this.timeControl = 300;
    this.rematch = {};
    this._timerInterval = null;
  }

  broadcast(msg, excludeWs=null) {
    const str = JSON.stringify(msg);
    for (const s of this.sessions)
      if (s.ws !== excludeWs && s.ws.readyState === 1) s.ws.send(str);
  }

  sendTo(ws, msg) { if(ws.readyState===1) ws.send(JSON.stringify(msg)); }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket')
      return new Response('Expected WebSocket', { status: 426 });

    const url = new URL(request.url);
    const action = url.searchParams.get('action');
    const roomId = url.searchParams.get('roomId');
    const name = (url.searchParams.get('name') || 'Joueur').slice(0, 20);
    const tc = parseInt(url.searchParams.get('tc') || '300');

    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();

    if (action === 'create') {
      if (this.sessions.length >= 2) { server.close(1008,'Room full'); return new Response(null,{status:101,webSocket:client}); }
      this.timeControl = tc;
      this.sessions.push({ ws:server, color:'w', name });
      this.sendTo(server, { type:'roomCreated', roomId, color:'w', name });
    } else if (action === 'join') {
      if (this.sessions.length === 0) { server.close(1008,'Not found'); return new Response(null,{status:101,webSocket:client}); }
      if (this.sessions.length >= 2) { server.close(1008,'Room full'); return new Response(null,{status:101,webSocket:client}); }
      this.sessions.push({ ws:server, color:'b', name });
      this.startGame();
    }

    server.addEventListener('message', evt => {
      try { const msg=JSON.parse(evt.data); const s=this.sessions.find(x=>x.ws===server); if(s) this.handleMessage(msg,s); } catch {}
    });

    server.addEventListener('close', () => {
      const s = this.sessions.find(x=>x.ws===server);
      if (s && this.game && this.game.status==='playing') {
        this.game.status='disconnect';
        clearInterval(this._timerInterval);
        this.broadcast({type:'gameOver',reason:'disconnect',winner:s.color==='w'?'b':'w',disconnectedColor:s.color}, server);
      }
      this.sessions = this.sessions.filter(x=>x.ws!==server);
    });

    return new Response(null, { status:101, webSocket:client });
  }

  startGame() {
    this.game = newGameState(this.timeControl);
    this.rematch = {};
    clearInterval(this._timerInterval);
    this._timerInterval = setInterval(() => this.tick(), 1000);
    for (const s of this.sessions) {
      const opp = this.sessions.find(p=>p.color!==s.color);
      this.sendTo(s.ws, { type:'gameStart', color:s.color, myName:s.name, opponentName:opp?.name||'?', timeControl:this.timeControl, board:this.game.board, timers:this.game.timers });
    }
  }

  tick() {
    const g = this.game;
    if (!g||g.status!=='playing') { clearInterval(this._timerInterval); return; }
    g.timers[g.turn]--;
    if (g.timers[g.turn]<=0) {
      g.timers[g.turn]=0; g.status='timeout'; g.winner=g.turn==='w'?'b':'w';
      clearInterval(this._timerInterval);
      this.broadcast({type:'gameOver',reason:'timeout',winner:g.winner,timers:g.timers});
    } else {
      this.broadcast({type:'timerUpdate',timers:g.timers});
    }
  }

  handleMessage(msg, session) {
    const g = this.game;
    if (msg.type==='move') {
      if (!g||g.status!=='playing'||g.turn!==session.color) return;
      const {fr,fc,tr,tc,promotion}=msg;
      const legal=getLegalMoves(g.board,fr,fc,g.castling,g.enPassant);
      if (!legal.some(([mr,mc])=>mr===tr&&mc===tc)) { this.sendTo(session.ws,{type:'illegalMove'}); return; }
      applyMove(g,fr,fc,tr,tc,promotion||null);
      g.inCheck=isInCheck(g.board,g.turn);
      const hasAny=hasAnyLegalMove(g.board,g.turn,g.castling,g.enPassant);
      if (!hasAny) {
        g.status=g.inCheck?'checkmate':'stalemate'; g.winner=g.inCheck?session.color:null;
        clearInterval(this._timerInterval);
        this.broadcast({type:'gameOver',reason:g.status,winner:g.winner,board:g.board,lastMove:g.lastMove,moves:g.moves,timers:g.timers,capturedByWhite:g.capturedByWhite,capturedByBlack:g.capturedByBlack});
        return;
      }
      this.broadcast({type:'boardUpdate',board:g.board,turn:g.turn,lastMove:g.lastMove,moves:g.moves,inCheck:g.inCheck,timers:g.timers,capturedByWhite:g.capturedByWhite,capturedByBlack:g.capturedByBlack});
    }
    else if (msg.type==='resign') {
      if (!g||g.status!=='playing') return;
      g.status='resigned'; g.winner=session.color==='w'?'b':'w';
      clearInterval(this._timerInterval);
      this.broadcast({type:'gameOver',reason:'resigned',winner:g.winner,resignedColor:session.color});
    }
    else if (msg.type==='offerDraw') {
      const opp=this.sessions.find(s=>s.color!==session.color);
      if(opp) this.sendTo(opp.ws,{type:'drawOffer'});
    }
    else if (msg.type==='drawResponse') {
      if (msg.accepted) { if(g){g.status='draw';clearInterval(this._timerInterval);} this.broadcast({type:'gameOver',reason:'draw',winner:null}); }
      else { const opp=this.sessions.find(s=>s.color!==session.color); if(opp) this.sendTo(opp.ws,{type:'drawDeclined'}); }
    }
    else if (msg.type==='chat') {
      this.broadcast({type:'chat',from:session.name,color:session.color,text:(msg.text||'').slice(0,200)});
    }
    else if (msg.type==='newGame') {
      this.rematch[session.color]=true;
      const opp=this.sessions.find(s=>s.color!==session.color);
      if(opp) this.sendTo(opp.ws,{type:'rematchOffer'});
      if(this.rematch['w']&&this.rematch['b']) this.startGame();
    }
  }
}
