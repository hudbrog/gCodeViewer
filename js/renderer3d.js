/**
 * User: hudbrog (hudbrog@gmail.com)
 * Date: 10/21/12
 * Time: 4:59 PM
 */
GCODE.renderer3d = (function(){
// ***** PRIVATE ******
    var modelLoaded=false;
    var model;
    var prevX=0, prevY= 0, prevZ=0;
    var object;
    var geometry;

    var getContainerSize = function() {
        var container = document.getElementById('gcode');
        var w = container ? (container.clientWidth - 20) : (window.innerWidth - 360);
        var h = window.innerHeight - 75;
        return { width: Math.max(w, 300), height: Math.max(h, 300) };
    };

    var size = getContainerSize();
    var WIDTH = size.width, HEIGHT = size.height;
    var VIEW_ANGLE = 60,
        ASPECT = WIDTH / HEIGHT,
        NEAR = 0.1,
        FAR = 10000;

    var renderer;
    var scene;
    var camera = new THREE.PerspectiveCamera(VIEW_ANGLE, ASPECT, NEAR, FAR);
    var controls;

    var renderOptions = {
        showMoves: true,
        colorLine: 0x0088ff, // Šmolkově modrá
        colorMove: 0x00ff00,
        rendererType: "webgl"
    };

    var render = function(){
        if (!renderer || !scene || !camera) return;
        controls.update();
        renderer.render(scene, camera);
        requestAnimationFrame(render);
    };

    var buildModelIteration = function(layerNum){
        var j;
        var cmds  = model[layerNum];
        if(!cmds)return;
        for(j=0;j<cmds.length;j++){
            if(!cmds[j])continue;
            if(isNaN(cmds[j].x))cmds[j].x=prevX;
            if(isNaN(cmds[j].y))cmds[j].y=prevY;
            if(isNaN(cmds[j].z))cmds[j].z=prevZ;
            if(cmds[j].extrude) {
                var p1 = new THREE.Vector3(prevX, prevY, prevZ);
                var p2 = new THREE.Vector3(cmds[j].x, cmds[j].y, cmds[j].z);
                geometry.vertices.push(p1);
                geometry.vertices.push(p2);

                // Pseudo-stínování podle směru trysky (simulace světla z levého horního rohu)
                var dx = cmds[j].x - prevX;
                var dy = cmds[j].y - prevY;
                var len = Math.sqrt(dx * dx + dy * dy);
                var shade = 0.75; // základní jas
                if (len > 0.0001) {
                    // Směrový vektor světla (-0.7, 0.7)
                    var dot = ((-dx / len) * 0.7 + (dy / len) * 0.7);
                    shade = 0.72 + dot * 0.28; // rozsah jasu 0.44 až 1.0
                }
                // Jemné zesvětlení vyšších vrstev pro lepší čitelnost tvaru
                var zBoost = Math.min((cmds[j].z || 0) * 0.003, 0.15);
                shade = Math.min(1.0, Math.max(0.35, shade + zBoost));

                // Šmolkově modrá (R: 0.05, G: 0.58, B: 1.0) vynásobená stínem
                var c = new THREE.Color();
                c.setRGB(0.06 * shade, 0.60 * shade, 1.0 * shade);
                geometry.colors.push(c);
                geometry.colors.push(c);
            }
            prevX = cmds[j].x;
            prevY = cmds[j].y;
            prevZ = cmds[j].z;
        }
    };

    var buildModelIteratively = function(){
        var i;

        for(i=0;i<model.length;i+=1){
            buildModelIteration(i);
        }
        var lineMaterial = new THREE.LineBasicMaterial({
            vertexColors: THREE.VertexColors,
            lineWidth: 2,
            opacity: 0.9,
            fog: false
        });
        geometry.computeBoundingBox();
        object.add(new THREE.Line(geometry, lineMaterial, THREE.LinePieces));
        var center = new THREE.Vector3().add(geometry.boundingBox.min, geometry.boundingBox.max).divideScalar(2);
        object.position = center.multiplyScalar(-1);
    };

    var debugAxis = function(axisLength){
        function v(x,y,z){
            return new THREE.Vector3(x,y,z);
        }
        function createAxis(p1, p2, color){
            var line, lineGeometry = new THREE.Geometry(),
                lineMat = new THREE.LineBasicMaterial({color: color, lineWidth: 1});
            lineGeometry.vertices.push(p1, p2);
            line = new THREE.Line(lineGeometry, lineMat);
            scene.add(line);
        }
        createAxis(v(-axisLength, 0, 0), v(axisLength, 0, 0), 0xFF8888);
        createAxis(v(0, -axisLength, 0), v(0, axisLength, 0), 0x88FF88);
        createAxis(v(0, 0, -axisLength), v(0, 0, axisLength), 0x8888FF);
    };


// ***** PUBLIC *******
    return {
        init: function(){
            modelLoaded = false;
            var s = getContainerSize();
            WIDTH = s.width;
            HEIGHT = s.height;

            if(renderOptions["rendererType"]=="webgl")renderer = new THREE.WebGLRenderer({clearColor:0xf4f6f8, clearAlpha: 1, antialias: true});
            else if(renderOptions["rendererType"]=="canvas")renderer = new THREE.CanvasRenderer({clearColor:0xf4f6f8, clearAlpha: 1});
            else { console.log("unknown rendererType"); return;}

            scene = new THREE.Scene();
            var $container = $('#3d_container');
            camera = new THREE.PerspectiveCamera(VIEW_ANGLE, WIDTH / HEIGHT, NEAR, FAR);
            camera.position.z = 200;
            scene.add(camera);
            renderer.setSize(WIDTH, HEIGHT);
            $container.empty();
            $container.append(renderer.domElement);

            controls = new THREE.TrackballControls(camera, renderer.domElement);
            controls.rotateSpeed = 1.0;
            controls.zoomSpeed = 1.2;
            controls.panSpeed = 0.8;
            controls.noZoom = false;
            controls.noPan = false;
            controls.staticMoving = true;
            controls.dynamicDampingFactor = 0.3;
            controls.keys = [ 65, 83, 68 ];
        },
        resize: function(){
            if (!renderer || !camera) return;
            var s = getContainerSize();
            WIDTH = s.width;
            HEIGHT = s.height;
            camera.aspect = WIDTH / HEIGHT;
            camera.updateProjectionMatrix();
            renderer.setSize(WIDTH, HEIGHT);
            if (controls && controls.handleResize) {
                controls.handleResize();
            }
        },
        isModelReady: function(){
            return modelLoaded;
        },
        setOption: function(options){
            for(var opt in options){
                if(options.hasOwnProperty(opt))renderOptions[opt] = options[opt];
            }
        },
        setModel: function(mdl){
            model = mdl;
            modelLoaded=false;
        },
        doRender: function(){
            prevX=0;
            prevY=0;
            prevZ=0;
            object = new THREE.Object3D();
            geometry = new THREE.Geometry();
            this.init();
            if(model)modelLoaded=true;
            else return;
            buildModelIteratively();

            scene.add(object);
            debugAxis(100);
            render();
        }
    }
}());
